/* Core module: "Adjust with Claude" for one Workout Day.
   Same assistant contract as core-assistant.js: assistant.complete({ apiKey, model, system, user, schema }) -> reply text (JSON),
   rejecting with an Error whose `kind` names the failure. The reply is validated here BEFORE anything is shown.
   Applying is Today only (a Session from the proposal, or the active Session) or Permanent (the plan's Workout Day). See applyAdjustment. */
(function () {
  const LIMITS = { exercises: 12, sets: 10, reps: 100, weightLb: 1500, nameLength: 60 };
  const name = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
  const T = () => GymLog.exerciseTypes; // shared helper (src/exercise-types.js)
  const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  const RECENT_SESSIONS = 5, SESSIONS_KEY = 'sessions', LIB_KEY = 'exerciseLibrary', HISTORY_KEY = 'workoutDayHistory', HELD_KEY = 'todayVersion';
  const MESSAGES = {
    'no-key': 'Add your Anthropic API key in Settings (the person icon, top right) to adjust a Workout Day with Claude.',
    auth: 'Claude did not accept your API key. Check it in Settings (the person icon, top right): it may be mistyped, revoked, or out of credit.',
    'rate-limit': 'Claude is busy or you have reached a usage limit. Wait a minute and try again.',
    server: 'Claude is having trouble right now. Nothing was changed. Try again later.',
    network: 'Could not reach Claude. You may be offline: connect to the internet and try again. Your Workout Day is unchanged.',
    refused: 'Claude declined to adjust this Workout Day. Try rewording what you need, then try again.',
    'cut-off': 'The answer was too long for Claude to finish. Try again, or ask for something simpler.',
    'bad-response': 'Claude sent back something this app could not read, so nothing was changed. Try again.',
    unknown: 'Something went wrong talking to Claude, so nothing was changed. Try again.',
    invalid: 'Claude sent back a Workout Day this app could not use, so nothing was changed. Try again, or word your request differently.',
  };
  const fail = (kind) => ({ status: 'error', kind, message: MESSAGES[kind] });
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  // Clean [{ name, type?, sets, reps?, weight?, seconds? }] or null when the reply is not usable.
  function validExercises(raw) {
    if (!raw || !Array.isArray(raw.exercises) || raw.exercises.length < 1 || raw.exercises.length > LIMITS.exercises) return null;
    const seen = {}, out = [];
    for (const e of raw.exercises) {
      const n = e && name(e.name);
      if (!n || n.length > LIMITS.nameLength || seen[n.toLowerCase()]) return null;
      seen[n.toLowerCase()] = true;
      const v = T().replyExercise(e, LIMITS);
      if (!v.exercise) return null;
      out.push(Object.assign({ name: n }, v.exercise));
    }
    return out;
  }

  function diff(base, next) {
    const target = (e) => T().targetOf(T().typeOf(e), e);
    const find = (list, n) => list.find((e) => same(e.name, n));
    return {
      removed: base.filter((e) => !find(next, e.name)).map((e) => ({ name: e.name })),
      added: next.filter((e) => !find(base, e.name)).map((e) => ({ name: e.name })),
      changed: next.filter((e) => find(base, e.name) && JSON.stringify(target(find(base, e.name))) !== JSON.stringify(target(e)))
        .map((e) => ({ name: find(base, e.name).name, from: target(find(base, e.name)), to: target(e) })),
    };
  }

  GymLog.registerCoreModule('adjust', (ctx) => {
    const P = () => GymLog.assistantPromptsAdjust;
    let pending = null;
    ctx.onDataReplaced.push(() => { pending = null; ctx.storage.write(HELD_KEY, null); });
    const dateKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

    // The Exercises being adjusted: the active Session's (if any) else the Workout Day's.
    function context(dayId) {
      const sessions = ctx.storage.read(SESSIONS_KEY) || []; // key owned by core-sessions.js
      const session = sessions.find((s) => s.status === 'active');
      if (session) {
        return { inSession: true, dayId: session.dayId, dayName: session.dayName,
          base: session.exercises.filter((e) => !e.skipped || e.sets.length).map((e) => Object.assign({ name: e.name, done: e.sets.length }, T().targetOf(T().typeOf(e), e.target))) };
      }
      const day = ctx.getPlan().days.find((d) => d.id === dayId);
      if (!day) throw new Error('Unknown Workout Day');
      return { inSession: false, dayId: day.id, dayName: day.name, base: day.exercises.map((e) => Object.assign({ name: e.name }, T().targetOf(T().typeOf(e), e))) };
    }

    // The last few finished Sessions: the Best Set of each Exercise that has Sets. (Same rule as core-assistant.js.)
    function recentResults() {
      const done = (ctx.storage.read(SESSIONS_KEY) || []).filter((s) => s.status === 'finished');
      return done.slice(-RECENT_SESSIONS).reverse().map((s) => ({
        date: new Date(s.finishedAt).toISOString().slice(0, 10), dayName: s.dayName,
        exercises: s.exercises.map(T().recentOf).filter(Boolean),
      })).filter((s) => s.exercises.length);
    }
    function request(opts, c) {
      const recent = recentResults();
      const text = P().userMessage({
        profile: ctx.copy(ctx.storage.read('profile') || {}), recent, dayName: c.dayName, base: c.base, inSession: c.inSession,
        quickIds: opts.quick || [], note: String(opts.note == null ? '' : opts.note).trim(),
      });
      return { text, includesRecentResults: recent.length > 0, dayName: c.dayName, inSession: c.inSession };
    }

    // Claude may choose the type of NEW Exercises only. An Exercise already in the library or plan (matched by name, as withIds does) keeps
    // its type; if the reply's Target was for another type it is rebuilt for the kept type (defaults for missing fields, sets kept).
    function conform(exercises) {
      const known = (ctx.storage.read(LIB_KEY) || []).concat(ctx.getPlan().days.reduce((a, d) => a.concat(d.exercises), []));
      return exercises.map((e) => {
        const k = known.find((l) => same(l.name, e.name));
        if (!k || T().typeOf(k) === T().typeOf(e)) return e;
        return Object.assign({ name: e.name }, T().targetOf(T().typeOf(k), { sets: e.sets }));
      });
    }
    // Gives each proposed Exercise its library id (matched by name) or a new library entry. Persists the library if it grew or changed.
    function withIds(exercises) {
      const lib = ctx.storage.read(LIB_KEY) || []; // key owned by core-plan.js
      let grew = false;
      ctx.getPlan().days.forEach((d) => d.exercises.forEach((x) => { if (!lib.some((l) => l.id === x.id)) { lib.push(Object.assign({ id: x.id, name: x.name }, x.type ? { type: x.type } : {})); grew = true; } }));
      const out = exercises.map((e) => {
        let entry = lib.find((l) => same(l.name, e.name));
        if (!entry) { entry = Object.assign({ id: ctx.newId('ex'), name: e.name }, e.type ? { type: e.type } : {}); lib.push(entry); grew = true; }
        return Object.assign({ id: entry.id, name: entry.name }, T().targetOf(T().typeOf(e), e));
      });
      if (grew) ctx.storage.write(LIB_KEY, lib);
      return out;
    }
    const NOTHING_TO_UNDO = 'There is no permanent change to undo.';
    function undoTarget(dayId) {
      const history = ctx.storage.read(HISTORY_KEY) || [];
      let index = -1;
      history.forEach((h, i) => { if (!dayId || h.dayId === dayId) index = i; });
      if (index < 0) return { entry: null };
      const entry = history[index];
      const now = ctx.getPlan().days.find((d) => d.id === entry.dayId);
      if (!now) return { entry, index, problem: 'That Workout Day is no longer in your plan, so the change cannot be undone.' };
      if (!T().isPlanDay(entry.previous)) return { entry, index, problem: 'The earlier version of this Workout Day in the history is damaged, so it was not put back. Nothing was changed.' };
      if (JSON.stringify(now) !== JSON.stringify(entry.applied)) return { entry, index, problem: 'This Workout Day has been changed since, so the earlier version was not put back. Nothing was changed.' };
      return { entry, index };
    }

    return {
      // mode 'today': only today. Before a Session exists it holds the proposal as today's version of the day (no Session starts; the plan is not touched); during a Session
      //   it changes that Session only: Exercises with logged Sets stay (and take the proposal's Target if it lists them), every other
      //   Exercise is replaced by the proposal's, appended after the kept ones (the same rule as switching day mid-Session).
      // mode 'permanent': rewrites that Workout Day in the plan (same day id and name, library ids by name) and, if a Session is active,
      //   applies it to the Session too. The day as it was is appended to the Workout Day history first, so nothing is lost.
      // Returns { sessionStarted: false, heldForToday? }.
      applyAdjustment(opts) {
        if (!pending) throw new Error('There is no proposed adjustment to apply');
        const mode = opts && opts.mode;
        if (mode !== 'today' && mode !== 'permanent') throw new Error('Choose today only or make permanent');
        const list = ctx.storage.read(SESSIONS_KEY) || [];
        const session = list.find((s) => s.status === 'active');
        const plan = ctx.getPlan();
        const day = plan.days.find((d) => d.id === pending.dayId);
        if (!day && (mode === 'permanent' || !session)) throw new Error('That Workout Day no longer exists');
        const next = withIds(conform(pending.exercises));
        if (mode === 'permanent') {
          const history = ctx.storage.read(HISTORY_KEY) || [];
          const previous = ctx.copy(day);
          day.exercises = next;
          history.push({ dayId: day.id, replacedAt: Date.now(), previous, applied: ctx.copy(day) });
          ctx.storage.write(HISTORY_KEY, history);
          ctx.savePlan(plan);
        }
        let held = false;
        if (session) {
          const kept = session.exercises.filter((e) => e.sets.length);
          next.forEach((e) => {
            const k = kept.find((x) => x.exerciseId === e.id);
            // An Exercise with logged Sets keeps its own type (its Sets are in that unit); the new Target applies only when the type matches.
            if (k) { if (T().typeOf(k) === T().typeOf(e)) k.target = T().snapshotOf(e).target; } else kept.push(T().snapshotOf(e));
          });
          session.exercises = kept;
          ctx.storage.write(SESSIONS_KEY, list);
        } else if (mode === 'today') {
          // No Session: hold the revised day for today; Start (core-sessions.js) uses it once. Not in the backup.
          ctx.storage.write(HELD_KEY, { dayId: day.id, date: dateKey(Date.now()), exercises: next });
          held = true;
        }
        pending = null;
        return held ? { sessionStarted: false, heldForToday: true } : { sessionStarted: false };
      },
      // Today's version of a Workout Day ({ dayId, exercises: [{ id, name, type?, sets, reps?, weight?, seconds? }] }), or null if none was held today.
      getTodayVersion(dayId, opts) {
        const h = ctx.storage.read(HELD_KEY);
        const now = opts && opts.now !== undefined ? opts.now : Date.now();
        if (!h || h.dayId !== dayId || h.date !== dateKey(now) || !ctx.getPlan().days.some((d) => d.id === dayId)) return null;
        return { dayId: h.dayId, exercises: ctx.copy(h.exercises) };
      },
      clearTodayVersion() { ctx.storage.write(HELD_KEY, null); },
      // Earlier versions of a Workout Day replaced by Make permanent, oldest first: [{ dayId, replacedAt, previous, applied }].
      getWorkoutDayHistory: (dayId) => (ctx.storage.read(HISTORY_KEY) || []).filter((h) => h.dayId === dayId),
      // Undo for Make permanent: the latest history entry (for dayId if given, else of any day). Offered only while that Workout Day
      // in the plan still equals what Make permanent wrote, so a later edit is never overwritten. Never touches Sessions.
      canUndoLastAdjustment: (dayId) => !!undoTarget(dayId).entry && !undoTarget(dayId).problem,
      undoLastAdjustment(dayId) {
        const t = undoTarget(dayId);
        if (!t.entry || t.problem) return { ok: false, message: t.problem || NOTHING_TO_UNDO };
        const plan = ctx.getPlan();
        plan.days[plan.days.findIndex((d) => d.id === t.entry.dayId)] = ctx.copy(t.entry.previous);
        const history = ctx.storage.read(HISTORY_KEY) || [];
        history.splice(t.index, 1);
        ctx.storage.write(HISTORY_KEY, history);
        ctx.savePlan(plan);
        return { ok: true };
      },
      getPendingAdjustment: () => (pending ? { dayId: pending.dayId, exercises: ctx.copy(pending.exercises) } : null),
      cancelAdjustment() { pending = null; },
      getAdjustRequestPreview: (opts) => request(opts, context(opts.dayId)),
      async proposeAdjustment(opts) {
        const c = context(opts.dayId);
        if (!ctx.storage.read('apiKey')) return fail('no-key');
        let text;
        try {
          text = await ctx.assistant.complete({
            apiKey: ctx.storage.read('apiKey'), model: ctx.storage.read('claudeModel') || 'sonnet-5.5',
            system: P().system, user: request(opts, c).text, schema: P().schema,
          });
        } catch (e) { return fail(e && MESSAGES[e.kind] ? e.kind : 'unknown'); }
        let raw = null;
        try { raw = JSON.parse(text); } catch (e) { raw = null; }
        const valid = validExercises(raw);
        if (!valid) return fail('invalid');
        const exercises = conform(valid);
        pending = { dayId: c.dayId, exercises };
        return { status: 'ok', proposal: { name: c.dayName, exercises: ctx.copy(exercises) }, changes: diff(c.base, exercises) };
      },
    };
  });
})();
