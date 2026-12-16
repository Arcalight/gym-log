/* Gym Log core: all domain rules live here. The only seam tests (and the UI) use.
   createCore({ storage }) where storage = { read(key), write(key, value) } (see storage-local.js).
   Plain script, no build step; exposes window.GymLog.createCore. */
window.GymLog = window.GymLog || {};
(function () {
  const PLAN_KEY = 'workoutPlan';
  // Identity: every Workout Day and Exercise carries a stable opaque `id`. Names are labels and may change;
  // anything that must survive a rename (Sessions, history) refers to the id, never the name.
  const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const ex = (name, sets, reps, weight) => ({ id: 'ex-' + slug(name), name, sets, reps, weight });
  const day = (name, exercises) => ({ id: 'day-' + slug(name), name, exercises });

  function starterPlan() {
    return {
      days: [
        day('Push', [ex('Bench Press', 3, 8, 135), ex('Overhead Press', 3, 10, 75), ex('Incline DB Press', 3, 10, 50), ex('Triceps Pushdown', 3, 12, 40)]),
        day('Pull', [ex('Barbell Row', 3, 8, 115), ex('Lat Pulldown', 3, 10, 110), ex('Face Pull', 3, 15, 35), ex('Biceps Curl', 3, 12, 30)]),
        day('Legs', [ex('Back Squat', 3, 6, 185), ex('Romanian Deadlift', 3, 8, 155), ex('Leg Press', 3, 12, 270), ex('Calf Raise', 3, 15, 120)]),
      ],
    };
  }

  const copy = (v) => JSON.parse(JSON.stringify(v));

  // Extension point: each area of the core (Sessions, Profile, plan editing, ...) lives in its own file and
  // registers a factory here. A factory gets ctx = { storage, getPlan(), savePlan(plan), copy, newId() } and
  // returns an object of operations that is merged into the core. This keeps parallel work out of this file.
  const modules = [];
  GymLog.registerCoreModule = function (name, factory) { modules.push({ name, factory }); };

  let idCounter = 0;
  const newId = (prefix) => (prefix || 'id') + '-' + Date.now().toString(36) + '-' + (idCounter++).toString(36) + Math.random().toString(36).slice(2, 6);

  GymLog.createCore = function ({ storage, assistant }) {
    if (!storage) throw new Error('createCore needs a storage adapter');
    let plan = storage.read(PLAN_KEY);
    if (!plan) { plan = starterPlan(); storage.write(PLAN_KEY, plan); }

    const ctx = {
      storage, assistant, copy, newId,
      // Modules that hold in-memory proposals push a function here; importBackup calls them all so nothing stale outlives an import.
      onDataReplaced: [],
      // Functions (oldName, newName) that core-plan calls after an Exercise is renamed (e.g. guides follow the new name).
      onExerciseRenamed: [],
      getPlan: () => copy(plan),
      savePlan: (next) => { plan = copy(next); storage.write(PLAN_KEY, plan); },
    };
    const api = { getWorkoutPlan: () => copy(plan) };
    ctx.api = api; // lets a module call operations of other modules at run time (not while it is being built)
    for (const m of modules) {
      const ops = m.factory(ctx);
      for (const k of Object.keys(ops)) {
        if (k in api) throw new Error('core module ' + m.name + ' redefines operation ' + k);
        api[k] = ops[k];
      }
    }
    return api;
  };
})();
