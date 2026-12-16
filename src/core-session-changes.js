/* Core module: changing the active Session on the fly (swap, skip, add, switch Workout Day).
   Every change applies to the active Session only. It never edits the Workout Plan or an existing library entry;
   a typed Exercise name that is new gets an entry in the Exercise library (key 'exerciseLibrary') so it autocompletes later.
   A skipped Exercise carries skipped: true and has no Sets, so Summary leaves it out of Exercises done.
   Exercises are referenced by id, so pre-fill and "last time" work for swapped and added Exercises.
   Operations return nothing; read the result with getActiveSession(). A finished Session is never changed: these operations only see the active Session. */
(function () {
  const KEY = 'sessions';
  const LIB_KEY = 'exerciseLibrary';
  const T = () => GymLog.exerciseTypes; // shared helper (src/exercise-types.js)
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  GymLog.registerCoreModule('session-changes', (ctx) => {
    const load = () => ctx.storage.read(KEY) || [];

    // Library plus plan Exercises (the plan editor merges them lazily too).
    function library() {
      const lib = ctx.storage.read(LIB_KEY) || [];
      for (const d of ctx.getPlan().days) for (const x of d.exercises) {
        if (!lib.some((l) => l.id === x.id)) lib.push(Object.assign({ id: x.id, name: x.name }, x.type ? { type: x.type } : {}));
      }
      return lib;
    }
    // A snapshot for an Exercise: its plan Target (first Workout Day that has it), else a default Target of its type.
    function planned(r) {
      for (const d of ctx.getPlan().days) {
        const x = d.exercises.find((e) => e.id === r.id);
        if (x) return T().snapshotOf(x);
      }
      return T().snapshotOf({ id: r.id, name: r.name, type: r.type });
    }
    // ref = { exerciseId } (library) or { name } (typed). Returns { id, name, isNew, lib }.
    function resolve(ref) {
      const lib = library();
      if (ref && ref.exerciseId) {
        const hit = lib.find((l) => l.id === ref.exerciseId);
        if (!hit) throw new Error('Unknown Exercise');
        return { id: hit.id, name: hit.name, type: T().typeOf(hit), lib, isNew: false };
      }
      const name = String((ref && ref.name) == null ? '' : ref.name).trim().replace(/\s+/g, ' ');
      if (!name) throw new Error('Exercise needs a name');
      const hit = lib.find((l) => same(l.name, name));
      if (hit) return { id: hit.id, name: hit.name, type: T().typeOf(hit), lib, isNew: false };
      // Typed by hand and never seen before: the type defaults from the name (Plank is Timed, Push-Up is Bodyweight, ...).
      const type = T().defaultTypeForName(name);
      const made = Object.assign({ id: ctx.newId('ex'), name }, type === 'weighted' ? {} : { type });
      lib.push(made);
      return { id: made.id, name, type, lib, isNew: true };
    }

    function change(fn) {
      const list = load();
      const session = list.find((s) => s.status === 'active');
      if (!session) throw new Error('No active Session');
      fn(session);
      ctx.storage.write(KEY, list);
    }
    const find = (session, id) => {
      const e = session.exercises.find((x) => x.exerciseId === id);
      if (!e) throw new Error('Exercise is not in this Session');
      return e;
    };
    const keepLibrary = (r) => { if (r.isNew) ctx.storage.write(LIB_KEY, r.lib); };

    return {
      // Replaces an Exercise in its slot with another, keeping the Target. If the swapped-out Exercise already has
      // logged Sets, it stays in the Session with them and the new Exercise is inserted right after it.
      swapSessionExercise(exerciseId, ref) {
        const r = resolve(ref);
        change((session) => {
          const i = session.exercises.indexOf(find(session, exerciseId));
          const old = session.exercises[i];
          if (r.id !== exerciseId && session.exercises.some((x) => x.exerciseId === r.id)) throw new Error(r.name + ' is already in this Session');
          // The sets carry over; the other Target fields are the new type's (kept when the old Exercise had them, else defaults).
          const next = T().snapshotOf(Object.assign({ id: r.id, name: r.name, type: r.type }, old.target));
          if (old.sets.length) session.exercises.splice(i + 1, 0, next);
          else session.exercises[i] = next;
        });
        keepLibrary(r);
      },
      // Appends an Exercise (library or typed) with its plan Target, or a default Target if it is in no Workout Day.
      addSessionExercise(ref) {
        const r = resolve(ref);
        change((session) => {
          if (session.exercises.some((x) => x.exerciseId === r.id)) throw new Error(r.name + ' is already in this Session');
          session.exercises.push(planned(r));
        });
        keepLibrary(r);
      },
      // Moves the Session to another Workout Day: Exercises with logged Sets stay (in place, with their snapshots),
      // every other Exercise of the old day (unlogged, skipped, swapped or added) is dropped, and the new day's
      // Exercises not already kept are appended with the plan Targets. The Session's day label becomes the new day,
      // so Summary compares it with earlier finished Sessions of the new day.
      switchSessionDay(dayId) {
        const day = ctx.getPlan().days.find((d) => d.id === dayId);
        if (!day) throw new Error('Unknown Workout Day');
        change((session) => {
          const kept = session.exercises.filter((x) => x.sets.length);
          day.exercises.forEach((x) => {
            if (!kept.some((k) => k.exerciseId === x.id)) kept.push(T().snapshotOf(x));
          });
          session.exercises = kept;
          session.dayId = day.id;
          session.dayName = day.name;
        });
      },
      // Skip needs no Sets (a skipped Exercise has none); undo with unskipSessionExercise.
      skipSessionExercise(exerciseId) {
        change((session) => {
          const e = find(session, exerciseId);
          if (e.sets.length) throw new Error('Undo its Sets before skipping this Exercise');
          e.skipped = true;
        });
      },
      unskipSessionExercise(exerciseId) {
        change((session) => { delete find(session, exerciseId).skipped; });
      },
    };
  });
})();
