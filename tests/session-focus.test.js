/* Which Exercise of the active Session is "current" (expanded on the Session screen). Public core operations only. */
(function () {
const mk = () => GymLog.createCore({ storage: GymLog.createMemoryStorage() });
// Starter Push day: Bench Press, Overhead Press, Incline DB Press, Triceps Pushdown, 3 sets each.
const ids = ['ex-bench-press', 'ex-overhead-press', 'ex-incline-db-press', 'ex-triceps-pushdown'];
const logAll = (c, id) => { for (let i = 0; i < 3; i++) c.logSet(id, 100, 5); };

test('session focus: no active Session -> null', () => {
  assertEqual(mk().getCurrentExerciseId({}), null);
});

test('session focus: fresh Session -> the first Exercise', () => {
  const c = mk(); c.startSession('day-push');
  assertEqual(c.getCurrentExerciseId({}), ids[0]);
});

test('session focus: an Exercise with Sets remaining stays current, and a tapped one is honoured', () => {
  const c = mk(); c.startSession('day-push');
  c.logSet(ids[0], 100, 5);
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[0], advanceIfDone: true }), ids[0]);
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[2] }), ids[2]);
});

test('session focus: completing the Sets moves focus to the next Exercise with Sets remaining', () => {
  const c = mk(); c.startSession('day-push');
  logAll(c, ids[0]);
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[0], advanceIfDone: true }), ids[1]);
});

test('session focus: going back to a finished Exercise by tapping it is honoured (no advance)', () => {
  const c = mk(); c.startSession('day-push');
  logAll(c, ids[0]);
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[0] }), ids[0]);
});

test('session focus: skipped Exercises are never current; without a choice the first incomplete wins', () => {
  const c = mk(); c.startSession('day-push');
  c.skipSessionExercise(ids[0]);
  assertEqual(c.getCurrentExerciseId({}), ids[1]);
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[0] }), ids[1]);
});

test('session focus: finishing the last Exercise wraps to an earlier one still incomplete', () => {
  const c = mk(); c.startSession('day-push');
  c.logSet(ids[0], 100, 5);
  [1, 2, 3].forEach((i) => logAll(c, ids[i]));
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[3], advanceIfDone: true }), ids[0]);
});

test('session focus: everything complete -> the chosen Exercise, else the last one', () => {
  const c = mk(); c.startSession('day-push');
  ids.forEach((id) => logAll(c, id));
  assertEqual(c.getCurrentExerciseId({ preferredId: ids[3], advanceIfDone: true }), ids[3]);
  assertEqual(c.getCurrentExerciseId({}), ids[3]);
});
})();
