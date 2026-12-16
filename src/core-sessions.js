/* Core module: Sessions (start, log Sets live, undo, discard, resume).
   Stored under key 'sessions' as an array of Sessions, oldest first:
   { id, status: 'active'|'finished', startedAt (ms), finishedAt? (added by Finish, ticket #4),
     dayId, dayName,
     exercises: [{ exerciseId, name, type? ('bodyweight'|'timed'; missing = weighted), target, sets }] }
   Weighted: target {sets, reps, weight}, Sets {weight, reps}. Bodyweight: {sets, reps}, {reps}. Timed: {sets, seconds}, {seconds}.
   Exercises are referenced by id and also snapshotted (name, Target) so history survives renames and plan edits.
   At most one Session has status 'active'. Every change is written to storage immediately. */
(function () {
  const KEY = 'sessions', HELD_KEY = 'todayVersion'; // HELD_KEY is written by core-adjust.js ("Use for today only" with no Session)
  const T = () => GymLog.exerciseTypes; // shared helper (src/exercise-types.js)
  const dateKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  GymLog.registerCoreModule('sessions', (ctx) => {
    const load = () => ctx.storage.read(KEY) || [];
    const save = (list) => ctx.storage.write(KEY, list);
    const activeOf = (list) => list.find((s) => s.status === 'active') || null;

    // Last finished Session's Sets for an Exercise of the same type, else none (a type change starts fresh).
    function lastTime(list, exerciseId, type) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].status !== 'finished') continue;
        const e = list[i].exercises.find((x) => x.exerciseId === exerciseId && T().typeOf(x) === type);
        if (e && e.sets.length) return e.sets;
      }
      return [];
    }

    // The stored Session plus derived, never-stored fields: lastTime and prefill per Exercise.
    function view(list, session) {
      const v = ctx.copy(session);
      v.exercises.forEach((e) => {
        const type = T().typeOf(e);
        e.lastTime = lastTime(list, e.exerciseId, type);
        // Stepper start values, in the unit of the type: the last Set logged, else Last time's last Set, else the Target.
        const last = e.sets.length ? e.sets[e.sets.length - 1] : e.lastTime[e.lastTime.length - 1];
        const from = last || e.target;
        e.prefill = type === 'timed' ? { seconds: from.seconds } : type === 'bodyweight' ? { reps: from.reps } : { weight: from.weight, reps: from.reps };
      });
      return v;
    }

    function mutate(exerciseId, fn) {
      const list = load();
      const session = activeOf(list);
      if (!session) throw new Error('No active Session');
      const e = session.exercises.find((x) => x.exerciseId === exerciseId);
      if (!e) throw new Error('Exercise is not in this Session');
      fn(e);
      save(list);
      return view(list, session);
    }

    return {
      getActiveSession() {
        const list = load();
        const s = activeOf(list);
        return s ? view(list, s) : null;
      },
      startSession(dayId) {
        const list = load();
        if (activeOf(list)) throw new Error('A Session is already active');
        const day = ctx.getPlan().days.find((d) => d.id === dayId);
        if (!day) throw new Error('Unknown Workout Day');
        // A one-time "today's version" of this Workout Day (made today) replaces the plan's Exercises, once.
        const held = ctx.storage.read(HELD_KEY);
        const useHeld = !!held && held.dayId === day.id && held.date === dateKey(Date.now());
        if (held && (useHeld || held.dayId === day.id)) ctx.storage.write(HELD_KEY, null);
        const session = {
          id: ctx.newId('session'), status: 'active', startedAt: Date.now(), dayId: day.id, dayName: day.name,
          exercises: (useHeld ? held.exercises : day.exercises).map((e) => T().snapshotOf(e)),
        };
        list.push(session);
        save(list);
        return view(list, session);
      },
      // logSet(id, weight, reps) for a Weighted Exercise, or logSet(id, { weight, reps } | { reps } | { seconds }) for any type.
      logSet(exerciseId, a, b) {
        const v = a !== null && typeof a === 'object' ? a : { weight: a, reps: b };
        return mutate(exerciseId, (e) => {
          const type = T().typeOf(e);
          if (type === 'weighted' && !(typeof v.weight === 'number' && v.weight >= 0 && isFinite(v.weight))) throw new Error('Weight must be a number of pounds');
          if (type !== 'timed' && !(Number.isInteger(v.reps) && v.reps >= 1)) throw new Error('Reps must be a whole number of at least 1');
          if (type === 'timed' && !T().secondsOk(v.seconds)) throw new Error('Seconds must be a whole number from 1 to 600');
          if (type !== 'weighted' && v.weight !== undefined) throw new Error('A ' + type + ' Exercise has no weight');
          if (type !== 'timed' && v.seconds !== undefined) throw new Error('Only a timed Exercise is logged in seconds');
          if (type === 'timed' && v.reps !== undefined) throw new Error('A timed Exercise has no reps');
          if (e.skipped) throw new Error('This Exercise is skipped; undo the skip first');
          e.sets.push(type === 'timed' ? { seconds: v.seconds } : type === 'bodyweight' ? { reps: v.reps } : { weight: v.weight, reps: v.reps });
        });
      },
      undoLastSet(exerciseId) {
        return mutate(exerciseId, (e) => e.sets.pop());
      },
      discardSession() {
        const list = load();
        save(list.filter((s) => s.status !== 'active'));
      },
    };
  });
})();
