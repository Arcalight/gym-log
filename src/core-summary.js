/* Core module: Finish, Session Summary, Personal Records, History.
   Reads/writes the same 'sessions' list as core-sessions.js. Finishing sets status 'finished' and finishedAt;
   the Session operations there only touch the active Session, so a finished Session is locked.
   Best Set = an Exercise's top Set in a Session: Weighted heaviest weight (more reps breaks a tie), Bodyweight most reps,
   Timed longest seconds. Last time = the latest earlier finished Session where the Exercise has a Best Set AND the same type,
   whichever Workout Day. Personal Record = an Exercise's best Set value strictly beating every earlier finished Session of the
   same type; with no earlier same-type Sets there is nothing to beat, so no record (a type change starts fresh).
   Derived results omit `type` for Weighted (like stored data); read it with GymLog.exerciseTypes.typeOf.
   Exercises are matched by exerciseId, never by name. "Earlier" = earlier in the stored list (oldest first). */
(function () {
  const KEY = 'sessions';
  const T = () => GymLog.exerciseTypes; // shared helper (src/exercise-types.js)
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  // The number a Best Set is ranked by, per type: weight (lb), reps, or seconds. Types are never compared with each other.
  const metric = (type, t) => (type === 'timed' ? t.seconds : type === 'bodyweight' ? t.reps : t.weight);
  const UNIT = { weighted: 'lb', bodyweight: 'reps', timed: 'sec' };
  // The Set fields of a Best Set, in the shape of its type.
  const shape = (type, t) => (type === 'timed' ? { seconds: t.seconds } : type === 'bodyweight' ? { reps: t.reps } : { weight: t.weight, reps: t.reps });
  const typed = (type, o) => Object.assign(type === 'weighted' ? {} : { type }, o); // `type` is omitted for Weighted, as in stored data
  function changeSince(type, now, before) {
    if (!before) return { kind: 'new' };
    if (metric(type, now) !== metric(type, before)) return { kind: metric(type, now) > metric(type, before) ? 'up' : 'down', unit: UNIT[type], amount: Math.abs(metric(type, now) - metric(type, before)) };
    if (type === 'weighted' && now.reps !== before.reps) return { kind: now.reps > before.reps ? 'up' : 'down', unit: 'reps', amount: Math.abs(now.reps - before.reps) };
    return { kind: 'same' };
  }

  GymLog.registerCoreModule('summary', (ctx) => {
    const load = () => ctx.storage.read(KEY) || [];

    // Best value (weight, reps or seconds) for an Exercise of a type across the given Sessions (finished only, same type only).
    function best(sessions, exerciseId, type) {
      let top = null;
      sessions.forEach((s) => {
        if (s.status !== 'finished') return;
        s.exercises.forEach((e) => {
          if (e.exerciseId !== exerciseId || T().typeOf(e) !== type) return;
          e.sets.forEach((t) => { if (top === null || metric(type, t) > top) top = metric(type, t); });
        });
      });
      return top;
    }

    function summarize(list, idx) {
      const s = list[idx];
      const earlier = list.slice(0, idx);
      const done = s.exercises.filter((e) => e.sets.length);
      const personalRecords = [], exercises = [], recordSets = {};
      s.exercises.forEach((e) => {
        const type = T().typeOf(e);
        const prev = best(earlier, e.exerciseId, type);
        let runMax = -Infinity;
        recordSets[e.exerciseId] = e.sets.map((t) => {
          const isRecord = prev !== null && metric(type, t) > prev && metric(type, t) > runMax;
          runMax = Math.max(runMax, metric(type, t));
          return isRecord;
        });
        if (!e.sets.length) return;
        const bestSet = T().bestSetOf(type, e.sets);
        if (prev !== null && metric(type, bestSet) > prev) {
          personalRecords.push(typed(type, Object.assign({ exerciseId: e.exerciseId, name: e.name }, shape(type, bestSet), { previousBest: prev })));
        }
        // Last time: the latest earlier finished Session where this Exercise had the same type and a Best Set.
        let lastTime = null;
        for (let i = idx - 1; i >= 0 && !lastTime; i--) {
          if (list[i].status !== 'finished') continue;
          const o = list[i].exercises.find((x) => x.exerciseId === e.exerciseId && T().typeOf(x) === type);
          if (o) lastTime = T().bestSetOf(type, o.sets);
        }
        exercises.push(typed(type, { exerciseId: e.exerciseId, name: e.name, bestSet: shape(type, bestSet), change: changeSince(type, bestSet, lastTime) }));
      });
      const finishedAt = s.status === 'finished' ? s.finishedAt : null;
      return {
        sessionId: s.id, status: s.status, dayId: s.dayId, dayName: s.dayName, startedAt: s.startedAt, finishedAt,
        durationMs: (finishedAt === null ? Date.now() : finishedAt) - s.startedAt,
        exercisesDone: done.length, totalSets: sum(done.map((e) => e.sets.length)),
        exercises, personalRecords, recordSets, note: s.note || '',
      };
    }

    function summaryOf(sessionId) {
      const list = load();
      const idx = list.findIndex((s) => s.id === sessionId);
      if (idx < 0) throw new Error('Unknown Session');
      return summarize(list, idx);
    }

    return {
      finishSession(note) {
        const list = load();
        const idx = list.findIndex((s) => s.status === 'active');
        if (idx < 0) throw new Error('No active Session');
        list[idx].status = 'finished';
        list[idx].finishedAt = Date.now();
        list[idx].note = typeof note === 'string' ? note.trim() : '';
        ctx.storage.write(KEY, list);
        return summarize(list, idx);
      },
      getSessionSummary: summaryOf,
      setSessionNote(sessionId, note) {
        const list = load();
        const s = list.find((x) => x.id === sessionId);
        if (!s) throw new Error('Unknown Session');
        s.note = String(note || '').trim();
        ctx.storage.write(KEY, list);
        return summaryOf(sessionId);
      },
      // Finished Sessions, newest first, as summaries.
      listFinishedSessions() {
        const list = load();
        return list.map((s, i) => (s.status === 'finished' ? summarize(list, i) : null)).filter(Boolean).reverse();
      },
      // Best Set of an Exercise in each finished Session that has Sets for it, oldest first. Only Sessions of the Exercise's
      // current type (the type in its most recent finished Session) are listed, so a chart never mixes weight, reps and seconds.
      getExerciseHistory(exerciseId) {
        const rows = [];
        load().forEach((s) => {
          if (s.status !== 'finished') return;
          const e = s.exercises.find((x) => x.exerciseId === exerciseId);
          if (e && e.sets.length) rows.push({ s, type: T().typeOf(e), best: T().bestSetOf(T().typeOf(e), e.sets) });
        });
        const current = rows.length ? rows[rows.length - 1].type : null;
        return rows.filter((r) => r.type === current).map((r) => typed(r.type, Object.assign({ sessionId: r.s.id, finishedAt: r.s.finishedAt }, shape(r.type, r.best))));
      },
      // Exercises that have at least one logged Set in a finished Session (latest name wins).
      getHistoryExercises() {
        const map = {};
        load().forEach((s) => {
          if (s.status !== 'finished') return;
          s.exercises.forEach((e) => { if (e.sets.length) map[e.exerciseId] = typed(T().typeOf(e), { exerciseId: e.exerciseId, name: e.name }); });
        });
        return Object.keys(map).map((k) => map[k]);
      },
    };
  });
})();
