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
})();
