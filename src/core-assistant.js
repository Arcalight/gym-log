/* Core module: "Build my plan with Claude".
   The core owns the rules; the assistant adapter (injected into createCore as `assistant`) only talks to Claude:
     assistant.complete({ apiKey, model, system, user }) -> Promise<string>   (the reply text, a JSON document)
   and rejects with an Error whose `kind` is one of: 'auth' 'rate-limit' 'server' 'network' 'refused' 'cut-off' 'bad-response'.
   The reply is validated here BEFORE anything is shown; a bad reply changes nothing. */
(function () {
  const API_KEY_KEY = 'apiKey', MODEL_KEY = 'claudeModel', DEFAULT_MODEL = 'sonnet-5.5'; // same storage keys as core-profile.js
  const LIB_KEY = 'exerciseLibrary', UNDO_KEY = 'planUndo'; // exerciseLibrary is owned by core-plan.js
  const SESSIONS_KEY = 'sessions', RECENT_SESSIONS = 5;
  const LIMITS = { days: 7, exercisesPerDay: 12, sets: 10, reps: 100, weightLb: 1500, nameLength: 60 };
  const MESSAGES = {
    'no-key': 'Add your Anthropic API key in Settings (the person icon, top right) to build a plan with Claude.',
    auth: 'Claude did not accept your API key. Check it in Settings (the person icon, top right): it may be mistyped, revoked, or out of credit.',
    'rate-limit': 'Claude is busy or you have reached a usage limit. Wait a minute and try again.',
    server: 'Claude is having trouble right now. Nothing was changed. Try again later.',
    network: 'Could not reach Claude. You may be offline: connect to the internet and try again. Your plan is unchanged.',
    refused: 'Claude declined to build this plan. Check your Profile and note for anything unusual, then try again.',
    'cut-off': 'The plan was too long for Claude to finish. Try again, or ask for fewer days or exercises.',
    'bad-response': 'Claude sent back something this app could not read, so nothing was changed. Try again.',
    unknown: 'Something went wrong talking to Claude, so nothing was changed. Try again.',
    invalid: 'Claude sent back a plan this app could not use, so nothing was changed. Try again, or use Regenerate with some feedback.',
  };
  const fail = (kind, message) => ({ status: 'error', kind, message: message || MESSAGES[kind] });

  const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  const name = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

  // Returns a clean { days: [{ name, exercises: [{ name, sets, reps, weight }] }] } or null when the reply is not usable.
  function validPlan(raw) {
    if (!raw || !Array.isArray(raw.days) || raw.days.length < 1 || raw.days.length > LIMITS.days) return null;
    const days = [];
    for (const d of raw.days) {
      if (!d || !Array.isArray(d.exercises) || d.exercises.length < 1 || d.exercises.length > LIMITS.exercisesPerDay) return null;
      const dayName = name(d.name);
      if (!dayName || dayName.length > LIMITS.nameLength) return null;
      const seen = {}, exercises = [];
      for (const x of d.exercises) {
        const n = x && name(x.name);
        if (!n || n.length > LIMITS.nameLength || seen[n.toLowerCase()]) return null;
        seen[n.toLowerCase()] = true;
        if (!whole(x.sets, LIMITS.sets) || !whole(x.reps, LIMITS.reps)) return null;
        if (typeof x.weight !== 'number' || !isFinite(x.weight) || x.weight < 0 || x.weight > LIMITS.weightLb) return null;
        exercises.push({ name: n, sets: x.sets, reps: x.reps, weight: x.weight });
      }
      days.push({ name: dayName, exercises });
    }
    return { days };
  }

  GymLog.registerCoreModule('assistant', (ctx) => {
    let pending = null;
    const clean = (s) => String(s == null ? '' : s).trim();

    // The last few finished Sessions: the heaviest Set of each Exercise that has Sets.
    function recentResults() {
      const finished = (ctx.storage.read(SESSIONS_KEY) || []).filter((s) => s.status === 'finished');
      return finished.slice(-RECENT_SESSIONS).reverse().map((s) => ({
        date: new Date(s.finishedAt).toISOString().slice(0, 10), dayName: s.dayName,
        exercises: s.exercises.filter((e) => e.sets.length).map((e) => {
          const top = e.sets.reduce((b, t) => (t.weight > b.weight || (t.weight === b.weight && t.reps > b.reps) ? t : b));
          return { name: e.name, weight: top.weight, reps: top.reps };
        }),
      })).filter((s) => s.exercises.length);
    }
    function request(opts) {
      const recent = recentResults();
      const text = GymLog.assistantPrompts.userMessage({
        profile: ctx.copy(ctx.storage.read('profile') || {}), recent, note: clean(opts && opts.note),
        feedback: clean(opts && opts.feedback), previous: opts && opts.feedback ? pending : null,
      });
      return { text, includesRecentResults: recent.length > 0 };
    }
    // Shared with core-assistant-paste.js (same ctx object): the one validator and the one pending-plan path.
    ctx.proposeFromObject = (raw) => { const plan = validPlan(raw); if (!plan) return null; pending = plan; return ctx.copy(plan); };
    ctx.planRequest = request;
    return {
      async proposePlan(opts) {
        if (!ctx.storage.read(API_KEY_KEY)) return fail('no-key');
        let text;
        try { text = await ctx.assistant.complete({
          apiKey: ctx.storage.read(API_KEY_KEY), model: ctx.storage.read(MODEL_KEY) || DEFAULT_MODEL,
          system: GymLog.assistantPrompts.system, user: request(opts).text, schema: GymLog.assistantPrompts.planSchema,
        }); } catch (e) { return fail(e && MESSAGES[e.kind] ? e.kind : 'unknown'); }
        let raw = null;
        try { raw = JSON.parse(text); } catch (e) { raw = null; }
        const plan = validPlan(raw);
        if (!plan) return fail('invalid');
        pending = plan;
        return { status: 'ok', proposal: ctx.copy(pending) };
      },
      // Replaces the Workout Plan with the pending proposal. Exercises whose name matches the library keep that id.
      // Remembers the plan it replaced (one level) and the plan it installed, so Undo is only offered while nothing changed since.
      acceptPendingPlan() {
        if (!pending) throw new Error('There is no proposed plan to accept');
        const old = ctx.getPlan();
        const lib = ctx.storage.read(LIB_KEY) || [];
        old.days.forEach((d) => d.exercises.forEach((x) => { if (!lib.some((l) => l.id === x.id)) lib.push({ id: x.id, name: x.name }); }));
        const same = (a, b) => a.toLowerCase() === b.toLowerCase();
        const next = { days: pending.days.map((d) => ({
          id: ctx.newId('day'), name: d.name,
          exercises: d.exercises.map((x) => {
            let entry = lib.find((l) => same(l.name, x.name));
            if (!entry) { entry = { id: ctx.newId('ex'), name: x.name }; lib.push(entry); }
            return { id: entry.id, name: entry.name, sets: x.sets, reps: x.reps, weight: x.weight };
          }),
        })) };
        ctx.storage.write(LIB_KEY, lib);
        ctx.savePlan(next);
        ctx.storage.write(UNDO_KEY, { previous: old, accepted: ctx.getPlan() });
        pending = null;
      },
      cancelPendingPlan() { pending = null; },
      canUndoPlanReplacement() {
        const u = ctx.storage.read(UNDO_KEY);
        return !!u && JSON.stringify(u.accepted) === JSON.stringify(ctx.getPlan());
      },
      undoPlanReplacement() {
        const u = ctx.storage.read(UNDO_KEY);
        if (!u || JSON.stringify(u.accepted) !== JSON.stringify(ctx.getPlan())) throw new Error('There is nothing to undo');
        ctx.savePlan(u.previous);
        ctx.storage.write(UNDO_KEY, null);
      },
      getPlanRequestPreview: (opts) => request(opts),
      getPendingPlan: () => (pending ? ctx.copy(pending) : null),
    };
  });
})();
