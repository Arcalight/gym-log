/* Undo for "Make permanent" (Adjust with Claude), through the core's public operations.
   In-memory storage, canned FAKE assistant. No network. */
(function () {
  const x = (name, sets, reps, weight) => ({ name, sets, reps, weight });
  const LIGHT = { exercises: [x('Bench Press', 3, 8, 115), x('Cable Fly', 2, 12, 20)] };
  const mkCore = (storage, reply) => GymLog.createCore({ storage, assistant: { async complete() { return JSON.stringify(reply || LIGHT); } } });
  function setup(reply) {
    const storage = GymLog.createMemoryStorage();
    const core = mkCore(storage, reply);
    core.setApiKey('sk-ant-fake-key-1234');
    return { storage, core };
  }
  const day = (core, name) => core.getWorkoutPlan().days.find((d) => d.name === name);
  async function makePermanent(core, name) {
    await core.proposeAdjustment({ dayId: day(core, name).id });
    core.applyAdjustment({ mode: 'permanent' });
  }

  test('nothing to undo before any permanent adjustment', () => {
    const { core } = setup();
    assertEqual(core.canUndoLastAdjustment(), false);
    const r = core.undoLastAdjustment();
    assertEqual(r.ok, false);
    assertTrue(r.message.length > 0, 'says why');
  });

  test('Undo restores the Workout Day as it was and removes the history entry', async () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    await makePermanent(core, 'Push');
    assertTrue(core.canUndoLastAdjustment(), 'offered after Make permanent');
    assertTrue(core.canUndoLastAdjustment(day(core, 'Push').id), 'offered for that day');
    assertEqual(core.undoLastAdjustment(), { ok: true });
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(core.getWorkoutDayHistory(day(core, 'Push').id), []);
    assertEqual(core.canUndoLastAdjustment(), false);
  });

  test('Undo is refused, and changes nothing, once the day was edited by hand afterwards', async () => {
    const { core } = setup();
    await makePermanent(core, 'Push');
    const d = day(core, 'Push');
    core.renameWorkoutDay(d.id, 'Push Day');
    assertEqual(core.canUndoLastAdjustment(d.id), false);
    const plan = core.getWorkoutPlan(), history = core.getWorkoutDayHistory(d.id);
    const r = core.undoLastAdjustment(d.id);
    assertEqual(r.ok, false);
    assertTrue(/changed/i.test(r.message), 'clear message: ' + r.message);
    assertEqual(core.getWorkoutPlan(), plan);
    assertEqual(core.getWorkoutDayHistory(d.id), history);
  });

  test('Undo is refused when the day was deleted', async () => {
    const { core } = setup();
    await makePermanent(core, 'Push');
    core.deleteWorkoutDay(day(core, 'Push').id);
    const plan = core.getWorkoutPlan();
    assertEqual(core.undoLastAdjustment().ok, false);
    assertEqual(core.getWorkoutPlan(), plan);
  });

  test('Undo for one Workout Day leaves the other days and their history alone', async () => {
    const { core } = setup(LIGHT);
    await makePermanent(core, 'Push');
    const pull = day(core, 'Pull');
    await core.proposeAdjustment({ dayId: pull.id });
    core.applyAdjustment({ mode: 'permanent' });
    const pullNow = day(core, 'Pull');
    const pushId = day(core, 'Push').id;
    assertEqual(core.undoLastAdjustment(pushId), { ok: true });
    assertEqual(day(core, 'Push').exercises.map((e) => e.name), ['Bench Press', 'Overhead Press', 'Incline DB Press', 'Triceps Pushdown']);
    assertEqual(day(core, 'Pull'), pullNow);
    assertEqual(core.getWorkoutDayHistory(pull.id).length, 1);
    // with no day given, the most recent adjustment is the one undone
    assertEqual(core.undoLastAdjustment(), { ok: true });
    assertEqual(day(core, 'Pull'), pull);
  });

  test('Undo never touches Sessions', async () => {
    const { core } = setup();
    core.startSession(day(core, 'Push').id);
    core.logSet('ex-bench-press', 135, 8);
    await core.proposeAdjustment({ dayId: day(core, 'Push').id });
    core.applyAdjustment({ mode: 'permanent' });
    const active = core.getActiveSession();
    assertEqual(core.undoLastAdjustment(), { ok: true });
    assertEqual(core.getActiveSession(), active);
  });

  test('Undo is still offered after the app restarts (a new core on the same storage)', async () => {
    const { core, storage } = setup();
    const before = core.getWorkoutPlan();
    await makePermanent(core, 'Push');
    const again = mkCore(storage);
    assertTrue(again.canUndoLastAdjustment(), 'offered after restart');
    assertEqual(again.undoLastAdjustment(), { ok: true });
    assertEqual(again.getWorkoutPlan(), before);
  });

  test('Undo still works after the history goes through a backup', async () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    await makePermanent(core, 'Push');
    const fresh = mkCore(GymLog.createMemoryStorage());
    assertTrue(fresh.importBackup(JSON.stringify(core.exportBackup())).ok);
    assertTrue(fresh.canUndoLastAdjustment(), 'offered after import');
    assertEqual(fresh.undoLastAdjustment(), { ok: true });
    assertEqual(fresh.getWorkoutPlan(), before);
  });
})();
