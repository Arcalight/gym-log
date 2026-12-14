/* Plan editing, through the core's public operations only. */
const planCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const names = (xs) => xs.map((x) => x.name);
const dayByName = (core, n) => core.getWorkoutPlan().days.find((d) => d.name === n);

test('a Workout Day can be created, renamed and keeps its id when renamed', () => {
  const core = planCore();
  const d = core.addWorkoutDay('  Arms ');
  assertEqual(d.name, 'Arms');
  assertEqual(names(core.getWorkoutPlan().days), ['Push', 'Pull', 'Legs', 'Arms']);
  assertEqual(d.exercises, []);
  core.renameWorkoutDay(d.id, 'Arms and Abs');
  const after = core.getWorkoutPlan().days[3];
  assertEqual([after.id, after.name], [d.id, 'Arms and Abs']);
});

test('a Workout Day needs a non-empty name', () => {
  const core = planCore();
  let threw = false;
  try { core.addWorkoutDay('   '); } catch (e) { threw = true; }
  assertTrue(threw, 'blank name rejected');
  assertEqual(core.getWorkoutPlan().days.length, 3);
});

test('Workout Days can be reordered', () => {
  const core = planCore();
  const legs = dayByName(core, 'Legs');
  core.moveWorkoutDay(legs.id, 0);
  assertEqual(names(core.getWorkoutPlan().days), ['Legs', 'Push', 'Pull']);
  core.moveWorkoutDay(legs.id, 99);
  assertEqual(names(core.getWorkoutPlan().days), ['Push', 'Pull', 'Legs']);
});

test('a Workout Day can be deleted, but never the last one', () => {
  const core = planCore();
  core.deleteWorkoutDay(dayByName(core, 'Pull').id);
  core.deleteWorkoutDay(dayByName(core, 'Legs').id);
  assertEqual(names(core.getWorkoutPlan().days), ['Push']);
  let threw = false;
  try { core.deleteWorkoutDay(dayByName(core, 'Push').id); } catch (e) { threw = true; }
  assertTrue(threw, 'last day cannot be deleted');
  assertEqual(names(core.getWorkoutPlan().days), ['Push']);
});

test('plan edits survive re-creating the core on the same storage', () => {
  const storage = GymLog.createMemoryStorage();
  const a = planCore(storage);
  a.addWorkoutDay('Arms');
  a.moveWorkoutDay(dayByName(a, 'Arms').id, 0);
  assertEqual(names(planCore(storage).getWorkoutPlan().days), ['Arms', 'Push', 'Pull', 'Legs']);
});

test('a new Exercise is created the first time a name is used, with default Target', () => {
  const core = planCore();
  const arms = core.addWorkoutDay('Arms');
  const x = core.addExercise(arms.id, 'Hammer Curl');
  assertEqual([x.name, x.sets, x.reps, x.weight], ['Hammer Curl', 3, 10, 0]);
  assertTrue(!!x.id, 'has id');
  assertEqual(names(dayByName(core, 'Arms').exercises), ['Hammer Curl']);
});

test('adding an Exercise with a name already used reuses that Exercise id, ignoring case', () => {
  const core = planCore();
  const bench = dayByName(core, 'Push').exercises[0];
  const arms = core.addWorkoutDay('Arms');
  const again = core.addExercise(arms.id, 'bench press', { sets: 4, reps: 6, weight: 150 });
  assertEqual(again.id, bench.id);
  assertEqual(again.name, 'Bench Press');
  assertEqual([again.sets, again.reps, again.weight], [4, 6, 150]);
});

test('the same Exercise cannot be added twice to one day', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  let threw = false;
  try { core.addExercise(push.id, 'Bench Press'); } catch (e) { threw = true; }
  assertTrue(threw);
  assertEqual(dayByName(core, 'Push').exercises.length, 4);
});

test('Exercises can be removed and reordered within a day', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const [bench, ohp] = push.exercises;
  core.moveExercise(push.id, ohp.id, 0);
  assertEqual(names(dayByName(core, 'Push').exercises), ['Overhead Press', 'Bench Press', 'Incline DB Press', 'Triceps Pushdown']);
  core.removeExercise(push.id, bench.id);
  assertEqual(names(dayByName(core, 'Push').exercises), ['Overhead Press', 'Incline DB Press', 'Triceps Pushdown']);
});

test('Targets and the suggested starting weight can be edited', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const bench = push.exercises[0];
  core.updateTarget(push.id, bench.id, { sets: 5, reps: 5, weight: 145 });
  const b = dayByName(core, 'Push').exercises[0];
  assertEqual([b.sets, b.reps, b.weight], [5, 5, 145]);
  core.updateTarget(push.id, bench.id, { reps: 6 });
  assertEqual([dayByName(core, 'Push').exercises[0].sets, dayByName(core, 'Push').exercises[0].reps], [5, 6]);
});

test('invalid Targets are rejected and change nothing', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const bench = push.exercises[0];
  for (const bad of [{ sets: 0 }, { reps: -1 }, { sets: 2.5 }, { weight: -5 }, { weight: 'x' }]) {
    let threw = false;
    try { core.updateTarget(push.id, bench.id, bad); } catch (e) { threw = true; }
    assertTrue(threw, JSON.stringify(bad));
  }
  assertEqual(dayByName(core, 'Push').exercises[0], bench);
});

test('swapping replaces the Exercise in place and keeps its Target', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const bench = push.exercises[0];
  const fly = core.swapExercise(push.id, bench.id, 'Cable Fly');
  const ex = dayByName(core, 'Push').exercises;
  assertEqual(names(ex), ['Cable Fly', 'Overhead Press', 'Incline DB Press', 'Triceps Pushdown']);
  assertTrue(fly.id !== bench.id, 'different Exercise');
  assertEqual([ex[0].sets, ex[0].reps, ex[0].weight], [3, 8, 135]);
});

test('the Exercise library suggests Exercises currently or previously used', () => {
  const core = planCore();
  const lib = () => core.getExerciseLibrary().map((x) => x.name);
  assertTrue(lib().includes('Bench Press') && lib().includes('Calf Raise'), 'starter Exercises');
  const push = dayByName(core, 'Push');
  core.removeExercise(push.id, push.exercises[0].id);
  assertTrue(lib().includes('Bench Press'), 'removed Exercise still suggested');
  core.deleteWorkoutDay(dayByName(core, 'Legs').id);
  assertTrue(lib().includes('Leg Press'), 'Exercise of deleted day still suggested');
  core.addExercise(push.id, 'Dips');
  assertTrue(lib().includes('Dips'));
  assertEqual(core.getExerciseLibrary().length, new Set(lib().map((n) => n.toLowerCase())).size);
});

test('the library persists, and a removed Exercise keeps its id when used again', () => {
  const storage = GymLog.createMemoryStorage();
  const a = planCore(storage);
  const push = dayByName(a, 'Push');
  const bench = push.exercises[0];
  a.removeExercise(push.id, bench.id);
  const b = planCore(storage);
  const back = b.addExercise(push.id, 'Bench Press');
  assertEqual(back.id, bench.id);
});

test('renaming an Exercise keeps its id everywhere, so history stays linked', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const bench = push.exercises[0];
  const arms = core.addWorkoutDay('Arms');
  core.addExercise(arms.id, 'Bench Press');
  core.renameExercise(bench.id, 'Flat Bench Press');
  const plan = core.getWorkoutPlan();
  const found = plan.days.flatMap((d) => d.exercises).filter((x) => x.id === bench.id);
  assertEqual(found.map((x) => x.name), ['Flat Bench Press', 'Flat Bench Press']);
  const lib = core.getExerciseLibrary();
  assertEqual(lib.filter((x) => x.id === bench.id).map((x) => x.name), ['Flat Bench Press']);
  assertTrue(!lib.some((x) => x.name === 'Bench Press'), 'old name gone');
  // typing the new name reuses the same Exercise
  assertEqual(core.addExercise(dayByName(core, 'Pull').id, 'flat bench press').id, bench.id);
});

test('renaming an Exercise to another Exercise name is rejected; changing only case is allowed', () => {
  const core = planCore();
  const bench = dayByName(core, 'Push').exercises[0];
  let threw = false;
  try { core.renameExercise(bench.id, 'overhead press'); } catch (e) { threw = true; }
  assertTrue(threw);
  core.renameExercise(bench.id, 'BENCH PRESS');
  assertEqual(dayByName(core, 'Push').exercises[0].name, 'BENCH PRESS');
});

test('renaming an Exercise that was removed from the plan still renames it in the library', () => {
  const core = planCore();
  const push = dayByName(core, 'Push');
  const bench = push.exercises[0];
  core.removeExercise(push.id, bench.id);
  core.renameExercise(bench.id, 'Barbell Bench');
  assertEqual(core.addExercise(push.id, 'Barbell Bench').id, bench.id);
});
