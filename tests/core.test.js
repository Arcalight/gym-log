/* All tests go through the core's public operations only, with an in-memory storage fake. */
const newCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });

test('a first-time user gets a starter Workout Plan of Push, Pull and Legs', () => {
  const plan = newCore().getWorkoutPlan();
  assertEqual(plan.days.map((d) => d.name), ['Push', 'Pull', 'Legs']);
  const push = plan.days[0];
  assertEqual(push.exercises[0], { name: 'Bench Press', sets: 3, reps: 8, weight: 135 });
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
