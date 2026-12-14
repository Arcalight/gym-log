/* Session tests: through the core's public operations only, with an in-memory storage fake. */
const sCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const exOf = (s, id) => s.exercises.find((e) => e.exerciseId === id);

test('starting a Session snapshots the Workout Day, Exercise names and Targets', () => {
  const core = sCore();
  const s = core.startSession('day-push');
  assertEqual(s.status, 'active');
  assertEqual(s.dayId, 'day-push');
  assertEqual(s.dayName, 'Push');
  assertTrue(typeof s.startedAt === 'number', 'startedAt is set');
  assertEqual(s.exercises.length, 4);
  assertEqual(exOf(s, 'ex-bench-press').name, 'Bench Press');
  assertEqual(exOf(s, 'ex-bench-press').target, { sets: 3, reps: 8, weight: 135 });
  assertEqual(core.getActiveSession().id, s.id);
});

test('with no history, steppers are pre-filled from the plan weight and Target reps', () => {
  const core = sCore();
  const e = exOf(core.startSession('day-push'), 'ex-bench-press');
  assertEqual(e.prefill, { weight: 135, reps: 8 });
  assertEqual(e.lastTime, []);
});

test('a logged Set is persisted at once and the Session resumes when the core is re-created', () => {
  const storage = GymLog.createMemoryStorage();
  const core = sCore(storage);
  core.startSession('day-push');
  core.logSet('ex-bench-press', 140, 8);
  core.logSet('ex-bench-press', 140, 7);
  const resumed = sCore(storage).getActiveSession();
  assertEqual(exOf(resumed, 'ex-bench-press').sets, [{ weight: 140, reps: 8 }, { weight: 140, reps: 7 }]);
});

test('after logging, the steppers are pre-filled from the last logged Set', () => {
  const core = sCore();
  core.startSession('day-push');
  const s = core.logSet('ex-bench-press', 145, 6);
  assertEqual(exOf(s, 'ex-bench-press').prefill, { weight: 145, reps: 6 });
});

test('more or fewer Sets than the Target can be logged', () => {
  const core = sCore();
  core.startSession('day-push');
  for (let i = 0; i < 5; i++) core.logSet('ex-bench-press', 135, 8);
  core.logSet('ex-overhead-press', 75, 10);
  const s = core.getActiveSession();
  assertEqual(exOf(s, 'ex-bench-press').sets.length, 5);
  assertEqual(exOf(s, 'ex-overhead-press').sets.length, 1);
  assertEqual(exOf(s, 'ex-incline-db-press').sets.length, 0);
});

test('undo removes only the last Set of that Exercise', () => {
  const core = sCore();
  core.startSession('day-push');
  core.logSet('ex-bench-press', 135, 8);
  core.logSet('ex-bench-press', 140, 8);
  core.logSet('ex-overhead-press', 75, 10);
  const s = core.undoLastSet('ex-bench-press');
  assertEqual(exOf(s, 'ex-bench-press').sets, [{ weight: 135, reps: 8 }]);
  assertEqual(exOf(s, 'ex-overhead-press').sets.length, 1);
  assertEqual(core.undoLastSet('ex-incline-db-press').exercises.length, 4, 'undo with no Sets is harmless');
});

test('undo is persisted', () => {
  const storage = GymLog.createMemoryStorage();
  const core = sCore(storage);
  core.startSession('day-push');
  core.logSet('ex-bench-press', 135, 8);
  core.undoLastSet('ex-bench-press');
  assertEqual(exOf(sCore(storage).getActiveSession(), 'ex-bench-press').sets, []);
});

test('discarding removes the unfinished Session, also after a restart', () => {
  const storage = GymLog.createMemoryStorage();
  const core = sCore(storage);
  core.startSession('day-push');
  core.logSet('ex-bench-press', 135, 8);
  core.discardSession();
  assertEqual(core.getActiveSession(), null);
  assertEqual(sCore(storage).getActiveSession(), null);
  core.startSession('day-pull');
  assertEqual(core.getActiveSession().dayName, 'Pull');
});

test('only one active Session can exist', () => {
  const core = sCore();
  const first = core.startSession('day-push');
  let threw = false;
  try { core.startSession('day-pull'); } catch (e) { threw = true; }
  assertTrue(threw, 'second start is refused');
  assertEqual(core.getActiveSession().id, first.id);
});

test('starting an unknown Workout Day, or logging an Exercise outside the Session, is refused', () => {
  const core = sCore();
  let threw = 0;
  try { core.startSession('nope'); } catch (e) { threw++; }
  core.startSession('day-push');
  try { core.logSet('ex-back-squat', 100, 5); } catch (e) { threw++; }
  try { core.logSet('ex-bench-press', 100, 0); } catch (e) { threw++; }
  assertEqual(threw, 3);
  try { sCore().logSet('ex-bench-press', 100, 5); } catch (e) { threw++; }
  assertEqual(threw, 4, 'logging with no Session is refused');
});

test('pre-fill and last time come from the last finished Session of that Exercise', () => {
  const storage = GymLog.createMemoryStorage();
  // Finishing arrives in a later ticket; seed the stored shape a finished Session will have.
  storage.write('sessions', [
    { id: 's1', status: 'finished', startedAt: 1, finishedAt: 2, dayId: 'day-push', dayName: 'Push',
      exercises: [{ exerciseId: 'ex-bench-press', name: 'Bench Press', target: { sets: 3, reps: 8, weight: 135 }, sets: [{ weight: 150, reps: 5 }] }] },
    { id: 's2', status: 'finished', startedAt: 10, finishedAt: 20, dayId: 'day-push', dayName: 'Push',
      exercises: [{ exerciseId: 'ex-bench-press', name: 'Bench Press', target: { sets: 3, reps: 8, weight: 135 }, sets: [{ weight: 145, reps: 8 }, { weight: 145, reps: 6 }] }] },
  ]);
  const e = exOf(sCore(storage).startSession('day-push'), 'ex-bench-press');
  assertEqual(e.lastTime, [{ weight: 145, reps: 8 }, { weight: 145, reps: 6 }]);
  assertEqual(e.prefill, { weight: 145, reps: 6 });
});
