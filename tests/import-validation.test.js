/* Backup import: Set and Profile validation, and stale pending/undo state after an import.
   Through the core's public operations, in-memory storage fake, fake assistant. Fake values only. */
(function () {
  const mk = (reply) => {
    const storage = GymLog.createMemoryStorage();
    const assistant = { async complete() { return JSON.stringify(reply); } };
    const core = GymLog.createCore({ storage, assistant });
    core.setApiKey('sk-ant-fake-key-1234');
    return { storage, core };
  };
  const finishedBackup = () => {
    const { core } = mk({});
    core.saveProfile({ age: 30, weightLb: 170, goal: 'Strength', equipment: ['Barbell'], background: { history: 'Fake', yearsTrained: 2 } });
    core.startSession('day-push');
    core.logSet('ex-bench-press', 140, 8);
    core.finishSession('');
    return JSON.parse(JSON.stringify(core.exportBackup()));
  };
  const rejected = (mutate, section) => {
    const file = finishedBackup();
    mutate(file.data);
    const target = mk({}).core;
    const before = JSON.stringify(target.exportBackup());
    const r = target.importBackup(JSON.stringify(file));
    assertTrue(r.ok === false, 'should be rejected');
    assertTrue(r.message.indexOf(section) >= 0, 'message names ' + section + ': ' + r.message);
    assertEqual(JSON.stringify(target.exportBackup()), before);
  };

  test('a backup with a logged Set of 0 reps or a negative weight is rejected', () => {
    rejected((d) => { d.sessions[0].exercises[0].sets[0].reps = 0; }, 'sessions');
    rejected((d) => { d.sessions[0].exercises[0].sets[0].weight = -5; }, 'sessions');
  });

  test('a backup with a Set of 1 rep at weight 0 (bodyweight) still imports', () => {
    const file = finishedBackup();
    file.data.sessions[0].exercises[0].sets[0] = { weight: 0, reps: 1 };
    assertTrue(mk({}).core.importBackup(JSON.stringify(file)).ok);
  });

  test('a backup with wrongly typed Profile fields is rejected', () => {
    rejected((d) => { d.profile.age = 'thirty'; }, 'profile');
    rejected((d) => { d.profile.weightLb = '170'; }, 'profile');
    rejected((d) => { d.profile.timePerWorkoutMin = {}; }, 'profile');
    rejected((d) => { d.profile.goal = 5; }, 'profile');
    rejected((d) => { d.profile.injuries = ['knee']; }, 'profile');
    rejected((d) => { d.profile.background = 'none'; }, 'profile');
    rejected((d) => { d.profile.background = { history: ['a'] }; }, 'profile');
    rejected((d) => { d.profile.equipment = 'barbell'; }, 'profile');
  });

  test('a backup whose Profile has absent or null fields still imports', () => {
    const file = finishedBackup();
    file.data.profile = { age: null, goal: 'Strength' };
    const { core } = mk({});
    assertTrue(core.importBackup(JSON.stringify(file)).ok);
    assertEqual(core.getProfile().goal, 'Strength');
    const f2 = finishedBackup();
    f2.data.profile = {};
    assertTrue(mk({}).core.importBackup(JSON.stringify(f2)).ok);
  });

  test('importing clears the plan-replacement Undo, even if the imported plan equals the one Claude installed', () => {
    const { core } = mk({});
    core.pastePlan(JSON.stringify({ days: [{ name: 'Mine', exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }] }] }));
    core.acceptPendingPlan();
    assertTrue(core.canUndoPlanReplacement(), 'Undo offered before import');
    assertTrue(core.importBackup(JSON.stringify(core.exportBackup())).ok);
    assertTrue(!core.canUndoPlanReplacement(), 'no stale Undo after import');
  });

  test('importing clears a pending proposed plan and a pending proposed adjustment', async () => {
    const { core } = mk({ exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 100 }] });
    core.pastePlan(JSON.stringify({ days: [{ name: 'Mine', exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }] }] }));
    await core.proposeAdjustment({ dayId: 'day-push' });
    assertTrue(core.getPendingPlan() && core.getPendingAdjustment(), 'both pending before import');
    assertTrue(core.importBackup(JSON.stringify(core.exportBackup())).ok);
    assertEqual(core.getPendingPlan(), null);
    assertEqual(core.getPendingAdjustment(), null);
    let threw = false;
    try { core.applyAdjustment({ mode: 'permanent' }); } catch (e) { threw = true; }
    assertTrue(threw, 'a stale adjustment cannot be applied');
  });

  test('a rejected import leaves pending and Undo state alone', async () => {
    const { core } = mk({});
    core.pastePlan(JSON.stringify({ days: [{ name: 'Mine', exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }] }] }));
    core.acceptPendingPlan();
    assertTrue(core.importBackup('not json').ok === false);
    assertTrue(core.canUndoPlanReplacement(), 'Undo kept');
  });
})();
