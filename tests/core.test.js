/* All tests go through the core's public operations only, with an in-memory storage fake. */
const newCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });

test('a first-time user gets a starter Workout Plan of Push, Pull and Legs', () => {
  const plan = newCore().getWorkoutPlan();
  assertEqual(plan.days.map((d) => d.name), ['Push', 'Pull', 'Legs']);
  const push = plan.days[0];
  assertEqual(push.exercises[0], { id: 'ex-bench-press', name: 'Bench Press', sets: 3, reps: 8, weight: 135 });
});

test('the Workout Plan is kept when the core is re-created on the same storage', () => {
  const storage = GymLog.createMemoryStorage();
  const first = newCore(storage).getWorkoutPlan();
  const second = newCore(storage).getWorkoutPlan();
  assertEqual(second, first);
});

test('changing a returned plan does not change the stored Workout Plan', () => {
  const core = newCore();
  core.getWorkoutPlan().days[0].name = 'Hacked';
  assertEqual(core.getWorkoutPlan().days[0].name, 'Push');
});

test('every Workout Day and Exercise has a unique stable id that is not its name', () => {
  const plan = newCore().getWorkoutPlan();
  const dayIds = plan.days.map((d) => d.id);
  const exIds = plan.days.flatMap((d) => d.exercises.map((e) => e.id));
  assertTrue(dayIds.every(Boolean) && exIds.every(Boolean), 'every day and exercise has an id');
  assertEqual(new Set(dayIds).size, dayIds.length);
  assertEqual(new Set(exIds).size, exIds.length);
  assertTrue(plan.days[0].id !== plan.days[0].name, 'a day id is not its name');
});

test('areas of the core can be added as separate modules that share the plan and storage', () => {
  GymLog.registerCoreModule('testprobe', (ctx) => ({
    probeFirstDay: () => ctx.getPlan().days[0].name,
    probeRename: (n) => { const p = ctx.getPlan(); p.days[0].name = n; ctx.savePlan(p); },
  }));
  const core = newCore();
  assertEqual(core.probeFirstDay(), 'Push');
  core.probeRename('Chest');
  assertEqual(core.getWorkoutPlan().days[0].name, 'Chest');
});
