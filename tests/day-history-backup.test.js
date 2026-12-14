/* The history of permanently adjusted Workout Days (kept by Adjust with Claude, "Make permanent") must travel
   with a backup. Through the core's public operations, in-memory storage fake. Fake values only. */
(function () {
  const mkCore = (storage) => GymLog.createCore({ storage });
  const entry = (n) => ({
    dayId: 'day-push', replacedAt: 1000 + n,
    previous: { id: 'day-push', name: 'Push', exercises: [{ id: 'ex-bench-press', name: 'Bench Press', sets: 3, reps: 8, weight: 135 }] },
    applied: { id: 'day-push', name: 'Push', exercises: [{ id: 'ex-machine-chest-press', name: 'Machine Chest Press', sets: 3, reps: 10, weight: 95 }] },
  });
  const withHistory = () => {
    const storage = GymLog.createMemoryStorage();
    const core = mkCore(storage);
    core.getWorkoutPlan();
    storage.write('workoutDayHistory', [entry(1), entry(2)]);
    return core;
  };

  test('a backup carries the history of permanently adjusted Workout Days and restores it', () => {
    const file = JSON.stringify(withHistory().exportBackup());
    const fresh = mkCore(GymLog.createMemoryStorage());
    const r = fresh.importBackup(file);
    assertTrue(r.ok, 'import should succeed: ' + (r.message || ''));
    assertEqual(fresh.getWorkoutDayHistory('day-push'), [entry(1), entry(2)]);
  });

  test('a backup made before day history existed still imports', () => {
    const file = JSON.parse(JSON.stringify(withHistory().exportBackup()));
    delete file.data.workoutDayHistory;
    const r = mkCore(GymLog.createMemoryStorage()).importBackup(JSON.stringify(file));
    assertTrue(r.ok, 'old backups must still import: ' + (r.message || ''));
  });

  test('a damaged day history is rejected and changes nothing', () => {
    const bad = [
      (h) => 'not a list',
      (h) => [{ replacedAt: 1, previous: {}, applied: {} }],            // no dayId
      (h) => [Object.assign({}, h[0], { replacedAt: 'yesterday' })],     // bad timestamp
      (h) => [Object.assign({}, h[0], { previous: 'x' })],               // previous not a day
      (h) => [Object.assign({}, h[0], { applied: null })],               // applied not a day
    ];
    for (const mutate of bad) {
      const file = JSON.parse(JSON.stringify(withHistory().exportBackup()));
      file.data.workoutDayHistory = mutate(file.data.workoutDayHistory);
      const target = mkCore(GymLog.createMemoryStorage());
      const before = JSON.stringify(target.getWorkoutPlan());
      const r = target.importBackup(JSON.stringify(file));
      assertTrue(r.ok === false, 'a damaged history must be rejected');
      assertTrue(/workoutDayHistory/.test(r.message), 'the message names the section');
      assertEqual(JSON.stringify(target.getWorkoutPlan()), before);
      assertEqual(target.getWorkoutDayHistory('day-push'), []);
    }
  });
})();
