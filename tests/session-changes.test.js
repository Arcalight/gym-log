/* Changing a Session on the fly: through the core's public operations only. */
(function () {
  const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
  const byId = (s, id) => s.exercises.find((e) => e.exerciseId === id);
  const ids = (s) => s.exercises.map((e) => e.exerciseId);

  test('swapping an unlogged Exercise from the library replaces it in its slot and keeps the Target', () => {
    const core = mk();
    core.startSession('day-push');
    core.swapSessionExercise('ex-bench-press', { exerciseId: 'ex-back-squat' });
    const s = core.getActiveSession();
    assertEqual(ids(s), ['ex-back-squat', 'ex-overhead-press', 'ex-incline-db-press', 'ex-triceps-pushdown']);
    assertEqual(byId(s, 'ex-back-squat').name, 'Back Squat');
    assertEqual(byId(s, 'ex-back-squat').target, { sets: 3, reps: 8, weight: 135 });
  });

  test('swapping an Exercise that has logged Sets keeps it with its Sets and puts the new one right after', () => {
    const core = mk();
    core.startSession('day-push');
    core.logSet('ex-bench-press', 135, 8);
    core.swapSessionExercise('ex-bench-press', { exerciseId: 'ex-back-squat' });
    const s = core.getActiveSession();
    assertEqual(ids(s), ['ex-bench-press', 'ex-back-squat', 'ex-overhead-press', 'ex-incline-db-press', 'ex-triceps-pushdown']);
    assertEqual(byId(s, 'ex-bench-press').sets, [{ weight: 135, reps: 8 }]);
    assertEqual(byId(s, 'ex-back-squat').sets, []);
    assertEqual(byId(s, 'ex-back-squat').target, { sets: 3, reps: 8, weight: 135 });
  });

  test('swapping to a typed name reuses a library Exercise case-insensitively, else adds a library entry; the plan is untouched', () => {
    const core = mk();
    const planBefore = JSON.stringify(core.getWorkoutPlan());
    const libBefore = core.getExerciseLibrary();
    core.startSession('day-push');
    core.swapSessionExercise('ex-bench-press', { name: '  back   SQUAT ' });
    assertEqual(core.getActiveSession().exercises[0].exerciseId, 'ex-back-squat');
    assertEqual(core.getExerciseLibrary(), libBefore);
    core.swapSessionExercise('ex-overhead-press', { name: 'Zercher Squat' });
    const z = core.getActiveSession().exercises[1];
    assertEqual(z.name, 'Zercher Squat');
    const lib = core.getExerciseLibrary();
    assertEqual(lib.filter((l) => l.name === 'Zercher Squat').length, 1);
    assertEqual(lib.filter((l) => l.id !== z.exerciseId).length, libBefore.length, 'existing entries unchanged');
    assertEqual(JSON.stringify(core.getWorkoutPlan()), planBefore);
  });

  test('a swapped-in Exercise gets pre-fill and last time from its own id', () => {
    const storage = GymLog.createMemoryStorage();
    const a = mk(storage);
    a.startSession('day-legs');
    a.logSet('ex-back-squat', 200, 5);
    a.finishSession();
    a.startSession('day-push');
    a.swapSessionExercise('ex-bench-press', { exerciseId: 'ex-back-squat' });
    const e = byId(a.getActiveSession(), 'ex-back-squat');
    assertEqual(e.lastTime, [{ weight: 200, reps: 5 }]);
    assertEqual(e.prefill, { weight: 200, reps: 5 });
  });

  test('swapping to an Exercise already in the Session, an unknown id, a blank name or an Exercise not in the Session is refused', () => {
    const core = mk();
    core.startSession('day-push');
    const before = JSON.stringify(core.getActiveSession());
    let n = 0;
    [['ex-bench-press', { exerciseId: 'ex-overhead-press' }], ['ex-bench-press', { exerciseId: 'nope' }],
      ['ex-bench-press', { name: '  ' }], ['ex-back-squat', { name: 'Dips' }]].forEach(([id, ref]) => {
      try { core.swapSessionExercise(id, ref); } catch (e) { n++; }
    });
    assertEqual(n, 4);
    assertEqual(JSON.stringify(core.getActiveSession()), before);
  });

  test('a finished Session cannot be changed', () => {
    const core = mk();
    core.startSession('day-push');
    core.finishSession();
    let threw = false;
    try { core.swapSessionExercise('ex-bench-press', { name: 'Dips' }); } catch (e) { threw = true; }
    assertTrue(threw);
  });

  test('a skipped Exercise is flagged, can be undone, and drops out of Exercises done', () => {
    const core = mk();
    const s0 = core.startSession('day-push');
    core.logSet('ex-bench-press', 135, 8);
    core.skipSessionExercise('ex-overhead-press');
    let s = core.getActiveSession();
    assertEqual(byId(s, 'ex-overhead-press').skipped, true);
    assertEqual(byId(s, 'ex-bench-press').skipped, undefined);
    assertEqual(s.exercises.length, 4);
    assertEqual(core.getSessionSummary(s0.id).exercisesDone, 1);
    core.unskipSessionExercise('ex-overhead-press');
    assertEqual(byId(core.getActiveSession(), 'ex-overhead-press').skipped, undefined);
  });

  test('an Exercise with logged Sets cannot be skipped, and a skipped Exercise cannot be logged', () => {
    const core = mk();
    core.startSession('day-push');
    core.logSet('ex-bench-press', 135, 8);
    let a = false, b = false;
    try { core.skipSessionExercise('ex-bench-press'); } catch (e) { a = true; }
    core.skipSessionExercise('ex-overhead-press');
    try { core.logSet('ex-overhead-press', 75, 10); } catch (e) { b = true; }
    assertTrue(a, 'skip with Sets refused');
    assertTrue(b, 'log on skipped refused');
    assertEqual(byId(core.getActiveSession(), 'ex-overhead-press').sets, []);
  });

  test('adding a library Exercise appends it with its plan Target; last time and pre-fill work by id', () => {
    const core = mk();
    core.startSession('day-legs');
    core.logSet('ex-back-squat', 190, 6);
    core.finishSession();
    core.startSession('day-push');
    core.addSessionExercise({ exerciseId: 'ex-back-squat' });
    const s = core.getActiveSession();
    assertEqual(ids(s)[4], 'ex-back-squat');
    const e = byId(s, 'ex-back-squat');
    assertEqual(e.target, { sets: 3, reps: 6, weight: 185 });
    assertEqual(e.lastTime, [{ weight: 190, reps: 6 }]);
    assertEqual(e.prefill, { weight: 190, reps: 6 });
  });

  test('adding a typed new Exercise gets a default Target and a library entry; the plan is untouched', () => {
    const core = mk();
    const planBefore = JSON.stringify(core.getWorkoutPlan());
    core.startSession('day-push');
    core.addSessionExercise({ name: 'Cable Fly' });
    const e = core.getActiveSession().exercises[4];
    assertEqual(e.name, 'Cable Fly');
    assertEqual(e.target, { sets: 3, reps: 10, weight: 0 });
    assertEqual(core.getExerciseLibrary().some((l) => l.id === e.exerciseId && l.name === 'Cable Fly'), true);
    assertEqual(JSON.stringify(core.getWorkoutPlan()), planBefore);
    core.logSet(e.exerciseId, 0, 12);
    assertEqual(byId(core.getActiveSession(), e.exerciseId).sets, [{ weight: 0, reps: 12 }]);
  });

  test('adding an Exercise already in the Session is refused', () => {
    const core = mk();
    core.startSession('day-push');
    let threw = false;
    try { core.addSessionExercise({ name: 'bench press' }); } catch (e) { threw = true; }
    assertTrue(threw);
    assertEqual(core.getActiveSession().exercises.length, 4);
  });

  test('switching the Workout Day keeps Exercises with Sets, drops unlogged ones, adds the new day and relabels the Session', () => {
    const core = mk();
    const planBefore = JSON.stringify(core.getWorkoutPlan());
    const s0 = core.startSession('day-push');
    core.logSet('ex-bench-press', 135, 8);
    core.skipSessionExercise('ex-overhead-press');
    core.addSessionExercise({ name: 'Dips' });
    core.switchSessionDay('day-legs');
    const s = core.getActiveSession();
    assertEqual(s.id, s0.id);
    assertEqual(s.startedAt, s0.startedAt);
    assertEqual(s.dayId, 'day-legs');
    assertEqual(s.dayName, 'Legs');
    assertEqual(ids(s), ['ex-bench-press', 'ex-back-squat', 'ex-romanian-deadlift', 'ex-leg-press', 'ex-calf-raise']);
    assertEqual(byId(s, 'ex-bench-press').sets, [{ weight: 135, reps: 8 }]);
    assertEqual(byId(s, 'ex-back-squat').target, { sets: 3, reps: 6, weight: 185 });
    assertEqual(JSON.stringify(core.getWorkoutPlan()), planBefore);
  });

  test('switching to a day that also holds a logged Exercise does not duplicate it', () => {
    const core = mk();
    core.addWorkoutDay('Mixed');
    const mixed = core.getWorkoutPlan().days.find((d) => d.name === 'Mixed');
    core.addExercise(mixed.id, 'Bench Press', { sets: 5, reps: 5, weight: 150 });
    core.addExercise(mixed.id, 'Dips');
    core.startSession('day-push');
    core.logSet('ex-bench-press', 135, 8);
    core.switchSessionDay(mixed.id);
    const s = core.getActiveSession();
    assertEqual(ids(s).length, 2);
    assertEqual(byId(s, 'ex-bench-press').target, { sets: 3, reps: 8, weight: 135 }, 'logged Exercise keeps its own snapshot');
    assertEqual(byId(s, 'ex-bench-press').sets.length, 1);
  });

  test('after switching day, Summary compares with Last time for the new day\'s Exercise', () => {
    const core = mk();
    core.startSession('day-legs');
    core.logSet('ex-back-squat', 100, 10);
    core.finishSession();
    core.startSession('day-push');
    core.logSet('ex-bench-press', 100, 10);
    core.switchSessionDay('day-legs');
    core.logSet('ex-back-squat', 100, 11);
    const sum = core.finishSession();
    assertEqual(sum.dayName, 'Legs');
    assertEqual(sum.exercises.find((x) => x.exerciseId === 'ex-back-squat').change, { kind: 'up', unit: 'reps', amount: 1 });
    assertEqual(sum.exercises.find((x) => x.exerciseId === 'ex-back-squat').bestSet, { weight: 100, reps: 11 });
    assertEqual(sum.exercisesDone, 2);
  });

  test('switching to an unknown day is refused and changes nothing; a finished Session cannot switch', () => {
    const core = mk();
    core.startSession('day-push');
    const before = JSON.stringify(core.getActiveSession());
    let a = false, b = false;
    try { core.switchSessionDay('day-nope'); } catch (e) { a = true; }
    assertTrue(a);
    assertEqual(JSON.stringify(core.getActiveSession()), before);
    core.finishSession();
    try { core.switchSessionDay('day-legs'); } catch (e) { b = true; }
    assertTrue(b);
  });
})();
