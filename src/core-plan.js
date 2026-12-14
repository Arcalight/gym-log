/* Core module: editing the Workout Plan by hand (Workout Days, Exercises, Targets, Exercise library).
   Registered with GymLog.registerCoreModule; see core.js. Identity: ids are stable, names are labels. */
(function () {
  const LIB_KEY = 'exerciseLibrary';
  const DEFAULT_TARGET = { sets: 3, reps: 10, weight: 0 };

  const cleanName = (n, what) => {
    const s = String(n == null ? '' : n).trim().replace(/\s+/g, ' ');
    if (!s) throw new Error(what + ' needs a name');
    return s;
  };
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const posInt = (v, what) => { if (!Number.isInteger(v) || v < 1) throw new Error(what + ' must be a whole number of 1 or more'); return v; };
  const weightOk = (v) => { if (typeof v !== 'number' || !isFinite(v) || v < 0) throw new Error('weight must be 0 or more pounds'); return v; };

  function checkedTarget(t, base) {
    const out = Object.assign({}, base);
    if (t && t.sets !== undefined) out.sets = posInt(t.sets, 'sets');
    if (t && t.reps !== undefined) out.reps = posInt(t.reps, 'reps');
    if (t && t.weight !== undefined) out.weight = weightOk(t.weight);
    return out;
  }
  const move = (list, i, to) => {
    const [item] = list.splice(i, 1);
    list.splice(Math.max(0, Math.min(list.length, to)), 0, item);
  };

  GymLog.registerCoreModule('plan-editing', (ctx) => {
    // Library: every Exercise ever in a Workout Day, so removed ones are still suggested.
    function library(plan) {
      const lib = ctx.storage.read(LIB_KEY) || [];
      let changed = false;
      for (const d of plan.days) for (const x of d.exercises) {
        if (!lib.some((l) => l.id === x.id)) { lib.push({ id: x.id, name: x.name }); changed = true; }
      }
      if (changed) ctx.storage.write(LIB_KEY, lib);
      return lib;
    }
    const day = (plan, id) => { const d = plan.days.find((x) => x.id === id); if (!d) throw new Error('no such Workout Day'); return d; };
    const exIn = (d, id) => { const i = d.exercises.findIndex((x) => x.id === id); if (i < 0) throw new Error('no such Exercise in this Workout Day'); return i; };

    // Find or create the library Exercise for a typed name. Mutates lib; caller persists.
    function resolve(lib, name) {
      const hit = lib.find((l) => same(l.name, name));
      if (hit) return hit;
      const made = { id: ctx.newId('ex'), name };
      lib.push(made);
      return made;
    }

    return {
      getExerciseLibrary() {
        return library(ctx.getPlan()).map((l) => ({ id: l.id, name: l.name })).sort((a, b) => a.name.localeCompare(b.name));
      },
      addWorkoutDay(name) {
        const plan = ctx.getPlan();
        const d = { id: ctx.newId('day'), name: cleanName(name, 'Workout Day'), exercises: [] };
        plan.days.push(d);
        ctx.savePlan(plan);
        return ctx.copy(d);
      },
      renameWorkoutDay(dayId, name) {
        const plan = ctx.getPlan();
        day(plan, dayId).name = cleanName(name, 'Workout Day');
        ctx.savePlan(plan);
      },
      moveWorkoutDay(dayId, toIndex) {
        const plan = ctx.getPlan();
        day(plan, dayId);
        move(plan.days, plan.days.findIndex((d) => d.id === dayId), toIndex);
        ctx.savePlan(plan);
      },
      deleteWorkoutDay(dayId) {
        const plan = ctx.getPlan();
        day(plan, dayId);
        if (plan.days.length === 1) throw new Error('the last Workout Day cannot be deleted');
        library(plan); // keep its Exercises suggestable
        plan.days = plan.days.filter((d) => d.id !== dayId);
        ctx.savePlan(plan);
      },
      addExercise(dayId, name, target) {
        const plan = ctx.getPlan();
        const d = day(plan, dayId);
        const lib = library(plan);
        const entry = resolve(lib, cleanName(name, 'Exercise'));
        if (d.exercises.some((x) => x.id === entry.id)) throw new Error(entry.name + ' is already in this Workout Day');
        const x = Object.assign({ id: entry.id, name: entry.name }, checkedTarget(target, DEFAULT_TARGET));
        d.exercises.push(x);
        ctx.storage.write(LIB_KEY, lib);
        ctx.savePlan(plan);
        return ctx.copy(x);
      },
      removeExercise(dayId, exerciseId) {
        const plan = ctx.getPlan();
        const d = day(plan, dayId);
        library(plan);
        d.exercises.splice(exIn(d, exerciseId), 1);
        ctx.savePlan(plan);
      },
      moveExercise(dayId, exerciseId, toIndex) {
        const plan = ctx.getPlan();
        const d = day(plan, dayId);
        move(d.exercises, exIn(d, exerciseId), toIndex);
        ctx.savePlan(plan);
      },
      updateTarget(dayId, exerciseId, target) {
        const plan = ctx.getPlan();
        const d = day(plan, dayId);
        const i = exIn(d, exerciseId);
        d.exercises[i] = checkedTarget(target, d.exercises[i]);
        ctx.savePlan(plan);
      },
      // Replace an Exercise in the plan (the Target stays). Not the in-Session swap.
      swapExercise(dayId, exerciseId, name) {
        const plan = ctx.getPlan();
        const d = day(plan, dayId);
        const i = exIn(d, exerciseId);
        const lib = library(plan);
        const entry = resolve(lib, cleanName(name, 'Exercise'));
        if (entry.id !== exerciseId && d.exercises.some((x) => x.id === entry.id)) throw new Error(entry.name + ' is already in this Workout Day');
        d.exercises[i] = Object.assign({}, d.exercises[i], { id: entry.id, name: entry.name });
        ctx.storage.write(LIB_KEY, lib);
        ctx.savePlan(plan);
        return ctx.copy(d.exercises[i]);
      },
      // Keeps the id, so history and past Sessions (which refer to the id) stay linked.
      renameExercise(exerciseId, name) {
        const plan = ctx.getPlan();
        const lib = library(plan);
        const entry = lib.find((l) => l.id === exerciseId);
        if (!entry) throw new Error('no such Exercise');
        const n = cleanName(name, 'Exercise');
        if (lib.some((l) => l.id !== exerciseId && same(l.name, n))) throw new Error('another Exercise is already called ' + n);
        const oldName = entry.name;
        entry.name = n;
        for (const d of plan.days) for (const x of d.exercises) if (x.id === exerciseId) x.name = n;
        ctx.storage.write(LIB_KEY, lib);
        ctx.savePlan(plan);
        ctx.onExerciseRenamed.forEach((fn) => fn(oldName, n));
      },
    };
  });
})();
