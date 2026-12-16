/* Review fixes: seconds stepping, day-history validation, Adjust never changes an existing Exercise's type, Rest timer storage
   validation. Through the core's public operations (and the shared exercise-types helper). In-memory storage, fake assistant. */
(function () {
  const ET = () => GymLog.exerciseTypes;

  test('stepSeconds: steps by 5 on the 5-grid, never below 5 or above 600; off-grid values step to the next grid value', () => {
    const s = (c, d) => ET().stepSeconds(c, d);
    assertEqual([s(30, 1), s(30, -1)], [35, 25]);
    assertEqual([s(5, -1), s(5, 1)], [5, 10]);
    assertEqual([s(7, 1), s(7, -1), s(45, 1), s(45, -1), s(3, -1)], [10, 5, 50, 40, 5]);
    assertEqual([s(600, 1), s(598, 1), s(600, -1)], [600, 600, 595]);
  });

  const mk = (storage, reply) => GymLog.createCore({ storage, assistant: { async complete() { return JSON.stringify(reply); } } });
  const setup = (reply) => { const storage = GymLog.createMemoryStorage(); const core = mk(storage, reply); core.setApiKey('sk-ant-fake-key-1234'); return { storage, core }; };
  const dayEx = (core, id) => core.getWorkoutPlan().days.find((d) => d.id === 'day-push').exercises.find((x) => x.id === id);
  const libType = (core, id) => core.getExerciseLibrary().find((l) => l.id === id).type;

  // Day history validation
  const goodDay = () => ({ id: 'day-push', name: 'Push', exercises: [{ id: 'ex-a', name: 'A', sets: 3, reps: 8, weight: 100 }] });
  const hist = (o) => [Object.assign({ dayId: 'day-push', replacedAt: 5, previous: goodDay(), applied: goodDay() }, o)];
  const importWith = (history) => {
    const file = JSON.parse(JSON.stringify(mk(GymLog.createMemoryStorage()).exportBackup()));
    file.data.workoutDayHistory = history;
    const target = mk(GymLog.createMemoryStorage());
    const before = JSON.stringify(target.getWorkoutPlan());
    const r = target.importBackup(JSON.stringify(file));
    return { r, target, unchanged: JSON.stringify(target.getWorkoutPlan()) === before && target.getWorkoutDayHistory('day-push').length === 0 };
  };

  test('backup: day history entries must hold full Workout Days with valid Exercises; bad ones are rejected naming the section', () => {
    const badEx = (x) => ({ id: 'day-push', name: 'Push', exercises: [x] });
    const cases = [
      hist({ previous: badEx({ id: 'ex-a', name: 'A', sets: 0, reps: 8, weight: 1 }) }),
      hist({ applied: badEx({ id: 'ex-a', name: 'A', type: 'timed', sets: 3, seconds: 601 }) }),
      hist({ applied: badEx({ id: 'ex-a', name: 'A', type: 'timed', sets: 3, reps: 5, seconds: 30 }) }),
      hist({ previous: { id: 'day-push', exercises: [] } }),
      hist({ previous: { id: 'day-push', name: 'Push', exercises: 'x' } }),
      hist({ applied: badEx({ name: 'A', sets: 3, reps: 8, weight: 1 }) }),
    ];
    cases.forEach((h, i) => {
      const { r, unchanged } = importWith(h);
      assertTrue(r.ok === false && /workoutDayHistory/.test(r.message), 'rejected naming section, case ' + i);
      assertTrue(unchanged, 'nothing changed, case ' + i);
    });
    const typed = hist({ previous: { id: 'day-push', name: 'Push', exercises: [{ id: 'ex-p', name: 'Plank', type: 'timed', sets: 3, seconds: 45 }] } });
    assertTrue(importWith(typed).r.ok, 'a valid typed day is accepted');
  });

  test('undo: refuses, changing nothing, when the earlier day in history is invalid', async () => {
    const { storage, core } = setup({ exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 115 }] });
    await core.proposeAdjustment({ dayId: 'day-push' });
    core.applyAdjustment({ mode: 'permanent' });
    const h = storage.read('workoutDayHistory');
    h[0].previous.exercises[0].sets = -2;
    storage.write('workoutDayHistory', h);
    const planBefore = JSON.stringify(core.getWorkoutPlan());
    const r = core.undoLastAdjustment('day-push');
    assertTrue(r.ok === false && r.message.length > 0, 'refused with a message');
    assertEqual(JSON.stringify(core.getWorkoutPlan()), planBefore);
    assertEqual(core.getWorkoutDayHistory('day-push').length, 1);
  });

  // Adjust and types
  test('Adjust permanent: an existing Exercise keeps its type and library type; its Target is rebuilt for that type', async () => {
    const { core } = setup({ exercises: [{ name: 'Bench Press', type: 'timed', sets: 4, seconds: 40 }, { name: 'Plank', type: 'bodyweight', sets: 2, reps: 9 }] });
    core.addExercise('day-push', 'Plank', { type: 'timed', sets: 3, seconds: 45 });
    const r = await core.proposeAdjustment({ dayId: 'day-push' });
    assertEqual(r.status, 'ok');
    const bench = r.proposal.exercises.find((e) => e.name === 'Bench Press');
    assertEqual([bench.type, bench.sets, bench.reps, bench.weight, bench.seconds], [undefined, 4, 10, 0, undefined], 'rebuilt as Weighted with defaults');
    assertEqual(r.proposal.exercises.find((e) => e.name === 'Plank'), { name: 'Plank', type: 'timed', sets: 2, seconds: 30 });
    assertEqual(r.changes.changed.find((c) => c.name === 'Plank').to, { type: 'timed', sets: 2, seconds: 30 }, 'preview shows the applied type');
    core.applyAdjustment({ mode: 'permanent' });
    assertEqual([dayEx(core, 'ex-bench-press').type, dayEx(core, 'ex-bench-press').sets, libType(core, 'ex-bench-press')], [undefined, 4, undefined]);
    const plank = core.getWorkoutPlan().days[0].exercises.find((x) => x.name === 'Plank');
    assertEqual([plank.type, plank.seconds, libType(core, plank.id)], ['timed', 30, 'timed']);
  });

  test('Adjust: a new Exercise keeps the type Claude gave; permanent then undo restores the exact day and leaves the library consistent', async () => {
    const { core } = setup({ exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 135 }, { name: 'Dead Hang', type: 'timed', sets: 3, seconds: 20 }] });
    const before = core.getWorkoutPlan();
    await core.proposeAdjustment({ dayId: 'day-push' });
    core.applyAdjustment({ mode: 'permanent' });
    const hang = core.getWorkoutPlan().days[0].exercises.find((x) => x.name === 'Dead Hang');
    assertEqual([hang.type, hang.seconds, libType(core, hang.id)], ['timed', 20, 'timed']);
    assertEqual(core.undoLastAdjustment('day-push'), { ok: true });
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(libType(core, 'ex-bench-press'), undefined);
  });

  test('Adjust today only: an existing Exercise keeps its type for the held day too', async () => {
    const { core } = setup({ exercises: [{ name: 'Bench Press', type: 'timed', sets: 3, seconds: 30 }] });
    await core.proposeAdjustment({ dayId: 'day-push' });
    core.applyAdjustment({ mode: 'today' });
    const held = core.getTodayVersion('day-push').exercises[0];
    assertEqual([held.type, held.sets, held.reps, held.weight], [undefined, 3, 10, 0]);
    assertEqual(libType(core, 'ex-bench-press'), undefined);
  });

  test('Rest timer: invalid stored values fall back to the default without throwing', () => {
    [{ enabled: true, seconds: 45 }, { enabled: 'on', seconds: 60 }, 'on', 7, [], { enabled: true }, { seconds: 60 }].forEach((bad) => {
      const storage = GymLog.createMemoryStorage();
      storage.write('restTimer', bad);
      assertEqual(mk(storage).getRestTimer(), { enabled: false, seconds: 90 }, JSON.stringify(bad));
    });
  });
})();
