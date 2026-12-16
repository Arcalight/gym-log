/* "Adjust with Claude" through the core's public operations: in-memory storage, canned FAKE assistant. No network. */
(function () {
  function fakeAssistant(reply) {
    const calls = [];
    return {
      calls,
      async complete(req) {
        calls.push(req);
        const r = typeof reply === 'function' ? reply(req, calls.length) : reply;
        if (r instanceof Error) throw r;
        return typeof r === 'string' ? r : JSON.stringify(r);
      },
    };
  }
  const failure = (kind) => Object.assign(new Error('fake ' + kind), { kind });
  function setup(reply) {
    const storage = GymLog.createMemoryStorage();
    const assistant = fakeAssistant(reply);
    const core = GymLog.createCore({ storage, assistant });
    core.setApiKey('sk-ant-fake-key-1234');
    return { storage, assistant, core };
  }
  const x = (name, sets, reps, weight) => ({ name, sets, reps, weight });
  const PUSH = (core) => core.getWorkoutPlan().days.find((d) => d.name === 'Push');
  // Starter Push: Bench Press 3x8@135, Overhead Press 3x10@75, Incline DB Press 3x10@50, Triceps Pushdown 3x12@40
  const LIGHT = { exercises: [x('Bench Press', 3, 8, 115), x('Incline DB Press', 3, 10, 50), x('Cable Fly', 2, 12, 20)] };

  test('Claude revises a Workout Day: the proposal lists what was removed, added and changed, and the plan is untouched', async () => {
    const { core } = setup(LIGHT);
    const before = core.getWorkoutPlan();
    const r = await core.proposeAdjustment({ dayId: PUSH(core).id, quick: ['shoulder'], note: '' });
    assertEqual(r.status, 'ok');
    assertEqual(r.proposal.exercises.map((e) => e.name), ['Bench Press', 'Incline DB Press', 'Cable Fly']);
    assertEqual(r.changes.removed.map((e) => e.name), ['Overhead Press', 'Triceps Pushdown']);
    assertEqual(r.changes.added.map((e) => e.name), ['Cable Fly']);
    assertEqual(r.changes.changed, [{ name: 'Bench Press', from: { sets: 3, reps: 8, weight: 135 }, to: { sets: 3, reps: 8, weight: 115 } }]);
    assertEqual(core.getWorkoutPlan(), before);
  });

  test('what is sent: the exact message the person was shown, with the Profile, the day, the chosen reasons and the note, never the key', async () => {
    const { core, assistant } = setup(LIGHT);
    core.saveProfile({ age: 52, injuries: 'Left shoulder pain overhead', goal: 'Get stronger' });
    const opts = { dayId: PUSH(core).id, quick: ['shoulder', 'tired'], note: 'only 30 minutes' };
    const shown = core.getAdjustRequestPreview(opts);
    await core.proposeAdjustment(opts);
    const sent = assistant.calls[0];
    assertEqual(sent.user, shown.text);
    ['Left shoulder pain overhead', 'Get stronger', 'Push', 'Overhead Press 3x10 @ 75 lb', 'My shoulder hurts', 'I am feeling tired', 'only 30 minutes']
      .forEach((t) => assertTrue(sent.user.indexOf(t) >= 0, 'includes ' + t));
    assertTrue(sent.user.indexOf('short on time') < 0, 'a chip that was not chosen is not sent');
    assertTrue(sent.user.indexOf('1234') < 0, 'the key is never in the message');
    assertEqual(sent.apiKey, 'sk-ant-fake-key-1234');
    assertTrue(/JSON/.test(sent.system) && /pounds/i.test(sent.system) && /conservative/i.test(sent.system), 'system prompt');
    assertEqual(sent.schema.required, ['exercises']);
  });

  const names = (list) => list.map((e) => e.name);

  test('Use for today only, before a Session exists: no Session starts; the revised day is held as today\'s version and the Workout Plan is untouched', async () => {
    const { core } = setup(LIGHT);
    const before = core.getWorkoutPlan();
    const bench = PUSH(core).exercises[0];
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    const r = core.applyAdjustment({ mode: 'today' });
    assertEqual(r, { sessionStarted: false, heldForToday: true });
    assertEqual(core.getActiveSession(), null);
    const held = core.getTodayVersion(PUSH(core).id);
    assertEqual(names(held.exercises), ['Bench Press', 'Incline DB Press', 'Cable Fly']);
    assertEqual(held.exercises[0].id, bench.id, 'a name in the library keeps its id, so Last time still works');
    assertEqual([held.exercises[0].sets, held.exercises[0].reps, held.exercises[0].weight], [3, 8, 115]);
    assertEqual(core.getTodayVersion('day-pull'), null);
    assertTrue(core.getExerciseLibrary().some((l) => l.name === 'Cable Fly' && l.id === held.exercises[2].id), 'a new Exercise joins the library');
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(core.getPendingAdjustment(), null);
  });

  test('starting that Workout Day then starts a Session from the held version, and the held version is cleared', async () => {
    const { core } = setup(LIGHT);
    const bench = PUSH(core).exercises[0];
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    core.applyAdjustment({ mode: 'today' });
    const s = core.startSession(PUSH(core).id);
    assertEqual([s.dayId, s.dayName], [PUSH(core).id, 'Push']);
    assertEqual(names(s.exercises), ['Bench Press', 'Incline DB Press', 'Cable Fly']);
    assertEqual(s.exercises[0].exerciseId, bench.id);
    assertEqual(s.exercises[0].target, { sets: 3, reps: 8, weight: 115 });
    assertEqual(core.getTodayVersion(PUSH(core).id), null);
    assertEqual(PUSH(core).exercises.length, 4, 'plan untouched');
    core.discardSession();
    assertEqual(names(core.startSession(PUSH(core).id).exercises).length, 4, 'the next start is the normal plan');
  });

  test('Back to normal plan discards the held version; starting another day leaves it alone', async () => {
    const { core } = setup(LIGHT);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    core.applyAdjustment({ mode: 'today' });
    core.startSession('day-pull');
    assertEqual(names(core.getActiveSession().exercises)[0], 'Barbell Row');
    core.discardSession();
    assertTrue(core.getTodayVersion(PUSH(core).id) !== null, 'still held for Push');
    core.clearTodayVersion();
    assertEqual(core.getTodayVersion(PUSH(core).id), null);
    assertEqual(core.startSession(PUSH(core).id).exercises.length, 4);
  });

  test('a held version from an earlier calendar day is ignored', async () => {
    const { storage, core } = setup(LIGHT);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    core.applyAdjustment({ mode: 'today' });
    const tomorrow = Date.now() + 36 * 3600 * 1000;
    assertEqual(core.getTodayVersion(PUSH(core).id, { now: tomorrow }), null);
    const old = storage.read('todayVersion');
    old.date = '2000-01-01';
    storage.write('todayVersion', old);
    assertEqual(core.getTodayVersion(PUSH(core).id), null);
    assertEqual(core.startSession(PUSH(core).id).exercises.length, 4);
  });

  test('importing a backup clears a held version; it is not part of the backup', async () => {
    const { core } = setup(LIGHT);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    core.applyAdjustment({ mode: 'today' });
    assertTrue(!('todayVersion' in core.exportBackup().data), 'not exported');
    const r = core.importBackup(core.exportBackup());
    assertEqual(r.ok, true);
    assertEqual(core.getTodayVersion(PUSH(core).id), null);
  });

  test('Use for today only during a Session: Exercises with logged Sets stay, the rest are replaced, the plan is untouched', async () => {
    const { core } = setup({ exercises: [x('Overhead Press', 2, 10, 55), x('Cable Fly', 2, 12, 20)] });
    const bench = PUSH(core).exercises[0], inc = PUSH(core).exercises[2];
    core.startSession(PUSH(core).id);
    core.logSet(bench.id, 135, 8);
    core.logSet(inc.id, 50, 10);
    const before = core.getWorkoutPlan();
    const p = await core.proposeAdjustment({});
    assertEqual(p.status, 'ok');
    assertEqual(core.applyAdjustment({ mode: 'today' }), { sessionStarted: false });
    const s = core.getActiveSession();
    assertEqual(names(s.exercises), ['Bench Press', 'Incline DB Press', 'Overhead Press', 'Cable Fly']);
    assertEqual(s.exercises[0].sets, [{ weight: 135, reps: 8 }]);
    assertEqual(s.exercises[1].sets, [{ weight: 50, reps: 10 }]);
    assertEqual(s.exercises[2].target, { sets: 2, reps: 10, weight: 55 });
    assertEqual([s.dayName, s.exercises.length], ['Push', 4]);
    assertEqual(core.getWorkoutPlan(), before);
  });

  test('during a Session the proposal is based on the Session as it is now, and logged Sets are marked as staying', async () => {
    const { core, assistant } = setup(LIGHT);
    const bench = PUSH(core).exercises[0];
    core.startSession(PUSH(core).id);
    core.logSet(bench.id, 135, 8);
    const shown = core.getAdjustRequestPreview({});
    assertTrue(shown.inSession);
    await core.proposeAdjustment({});
    assertEqual(assistant.calls[0].user, shown.text);
    assertTrue(/Bench Press 3x8 @ 135 lb \(already done in this Session: 1 Set, it stays\)/.test(shown.text), shown.text);
  });

  test('a logged Exercise that the proposal also lists keeps its Sets and takes the new Target', async () => {
    const { core } = setup(LIGHT);
    const bench = PUSH(core).exercises[0];
    core.startSession(PUSH(core).id);
    core.logSet(bench.id, 135, 8);
    await core.proposeAdjustment({});
    core.applyAdjustment({ mode: 'today' });
    const s = core.getActiveSession();
    assertEqual(names(s.exercises), ['Bench Press', 'Incline DB Press', 'Cable Fly']);
    assertEqual(s.exercises[0].sets, [{ weight: 135, reps: 8 }]);
    assertEqual(s.exercises[0].target.weight, 115);
  });

  test('Make permanent updates that Workout Day, keeps its id, name and Exercise ids, and keeps the previous version of the day', async () => {
    const { core } = setup(LIGHT);
    const before = PUSH(core);
    await core.proposeAdjustment({ dayId: before.id });
    assertEqual(core.applyAdjustment({ mode: 'permanent' }), { sessionStarted: false });
    const after = PUSH(core);
    assertEqual([after.id, after.name], [before.id, 'Push']);
    assertEqual(after.exercises.map((e) => [e.id, e.name, e.sets, e.reps, e.weight]).slice(0, 2),
      [[before.exercises[0].id, 'Bench Press', 3, 8, 115], [before.exercises[2].id, 'Incline DB Press', 3, 10, 50]]);
    assertEqual(core.getWorkoutPlan().days.map((d) => d.name), ['Push', 'Pull', 'Legs']);
    assertEqual(core.getActiveSession(), null, 'permanent does not start a Session by itself');
    const h = core.getWorkoutDayHistory(before.id);
    assertEqual(h.length, 1);
    assertEqual(h[0].previous, before);
    assertEqual(h[0].applied, after);
    assertTrue(typeof h[0].replacedAt === 'number');
  });

  test('Make permanent during a Session also applies to the Session, keeping logged Sets', async () => {
    const { core } = setup({ exercises: [x('Overhead Press', 2, 10, 55), x('Cable Fly', 2, 12, 20)] });
    const bench = PUSH(core).exercises[0];
    core.startSession(PUSH(core).id);
    core.logSet(bench.id, 135, 8);
    await core.proposeAdjustment({});
    core.applyAdjustment({ mode: 'permanent' });
    assertEqual(names(PUSH(core).exercises), ['Overhead Press', 'Cable Fly']);
    const s = core.getActiveSession();
    assertEqual(names(s.exercises), ['Bench Press', 'Overhead Press', 'Cable Fly']);
    assertEqual(s.exercises[0].sets, [{ weight: 135, reps: 8 }]);
  });

  test('every permanent change adds to the day history, newest last, and other days are unaffected', async () => {
    const { core } = setup((req, n) => (n === 1 ? LIGHT : { exercises: [x('Bench Press', 3, 8, 100)] }));
    const id = PUSH(core).id;
    await core.proposeAdjustment({ dayId: id });
    core.applyAdjustment({ mode: 'permanent' });
    await core.proposeAdjustment({ dayId: id });
    core.applyAdjustment({ mode: 'permanent' });
    const h = core.getWorkoutDayHistory(id);
    assertEqual(h.map((v) => v.previous.exercises.length), [4, 3]);
    assertEqual(core.getWorkoutDayHistory('day-pull'), []);
  });

  test('applying with nothing proposed is refused, and a proposal can only be applied once', async () => {
    const { core } = setup(LIGHT);
    let threw = false;
    try { core.applyAdjustment({ mode: 'today' }); } catch (e) { threw = true; }
    assertTrue(threw);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    core.applyAdjustment({ mode: 'today' });
    threw = false;
    try { core.applyAdjustment({ mode: 'today' }); } catch (e) { threw = true; }
    assertTrue(threw);
  });

  test('applying an unknown mode is refused and keeps the proposal', async () => {
    const { core } = setup(LIGHT);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    let threw = false;
    try { core.applyAdjustment({ mode: 'sometime' }); } catch (e) { threw = true; }
    assertTrue(threw);
    assertTrue(core.getPendingAdjustment() !== null);
  });

  test('the Workout Day history and a Session started from a proposal survive reopening the app', async () => {
    const { storage, core } = setup(LIGHT);
    const id = PUSH(core).id;
    await core.proposeAdjustment({ dayId: id });
    core.applyAdjustment({ mode: 'permanent' });
    const again = GymLog.createCore({ storage, assistant: fakeAssistant(LIGHT) });
    assertEqual(again.getWorkoutDayHistory(id).length, 1);
  });

  const exr = (o) => Object.assign({ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }, o);
  const BAD = {
    'not JSON at all': 'Sure! Here is a lighter day.',
    'JSON with an unexpected shape': { days: [] },
    'no Exercises': { exercises: [] },
    'an Exercise with no name': { exercises: [exr({ name: ' ' })] },
    'zero sets': { exercises: [exr({ sets: 0 })] },
    'negative reps': { exercises: [exr({ reps: -8 })] },
    'fractional sets': { exercises: [exr({ sets: 2.5 })] },
    'text instead of a number': { exercises: [exr({ weight: 'heavy' })] },
    'negative weight': { exercises: [exr({ weight: -5 })] },
    'a weight no one lifts': { exercises: [exr({ weight: 5000 })] },
    'an absurd number of sets': { exercises: [exr({ sets: 40 })] },
    'an absurd number of reps': { exercises: [exr({ reps: 500 })] },
    'too many Exercises': { exercises: Array.from({ length: 13 }, (_, i) => exr({ name: 'Move ' + i })) },
    'the same Exercise twice': { exercises: [exr(), exr({ name: 'bench  press' })] },
  };
  Object.keys(BAD).forEach((what) => {
    test('a reply with ' + what + ' is rejected: nothing changes and the person sees a clear error', async () => {
      const { core } = setup(BAD[what]);
      const before = core.getWorkoutPlan();
      const r = await core.proposeAdjustment({ dayId: PUSH(core).id });
      assertEqual([r.status, r.kind], ['error', 'invalid']);
      assertTrue(r.message.length > 20 && /try again/i.test(r.message), 'explains what to do: ' + r.message);
      assertEqual(core.getWorkoutPlan(), before);
      assertEqual(core.getPendingAdjustment(), null);
    });
  });

  const FAILURES = {
    auth: /key/i, 'rate-limit': /wait|minute/i, server: /later/i, network: /offline|internet|connection/i,
    refused: /declin/i, 'cut-off': /too long|try again/i, 'bad-response': /try again/i,
  };
  Object.keys(FAILURES).forEach((kind) => {
    test('when the assistant fails with "' + kind + '" the person gets a plain explanation and nothing changes', async () => {
      const { core } = setup(failure(kind));
      const before = core.getWorkoutPlan();
      const r = await core.proposeAdjustment({ dayId: PUSH(core).id });
      assertEqual([r.status, r.kind], ['error', kind]);
      assertTrue(FAILURES[kind].test(r.message), 'message for ' + kind + ': ' + r.message);
      assertTrue(r.message.indexOf('fake') < 0, 'does not leak adapter internals');
      assertEqual(core.getWorkoutPlan(), before);
      assertEqual(core.getPendingAdjustment(), null);
    });
  });

  test('an unexpected failure is reported as an error, never thrown', async () => {
    const { core } = setup(new Error('boom'));
    const r = await core.proposeAdjustment({ dayId: PUSH(core).id });
    assertEqual([r.status, r.kind], ['error', 'unknown']);
  });

  test('without an API key nothing is sent and the person is told to add one', async () => {
    const { core, assistant, storage } = setup(LIGHT);
    storage.write('apiKey', null);
    const r = await core.proposeAdjustment({ dayId: PUSH(core).id });
    assertEqual([r.status, r.kind], ['error', 'no-key']);
    assertTrue(/API key/.test(r.message) && /Settings/.test(r.message));
    assertEqual(assistant.calls.length, 0);
  });

  test('a good reply is kept pending until applied or cancelled; a later failure keeps what the person was looking at', async () => {
    const { core } = setup((req, n) => (n === 1 ? LIGHT : failure('network')));
    assertEqual(core.getPendingAdjustment(), null);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    assertEqual(core.getPendingAdjustment().exercises.length, 3);
    await core.proposeAdjustment({ dayId: PUSH(core).id });
    assertEqual(core.getPendingAdjustment().exercises.length, 3);
    core.cancelAdjustment();
    assertEqual(core.getPendingAdjustment(), null);
  });

  const finished = (finishedAt, dayName, exs) => ({
    id: 's' + finishedAt, status: 'finished', startedAt: finishedAt - 3600000, finishedAt, dayId: 'day-push', dayName,
    exercises: exs.map(([n, sets]) => ({ exerciseId: 'ex-' + n, name: n, target: { sets: 3, reps: 8, weight: 100 }, sets: sets.map(([weight, reps]) => ({ weight, reps })) })),
  });

  test('a recent-results summary is sent only when finished Sessions exist, and the person is told which', () => {
    const { storage, core } = setup(LIGHT);
    const o = { dayId: PUSH(core).id };
    assertEqual(core.getAdjustRequestPreview(o).includesRecentResults, false);
    assertTrue(core.getAdjustRequestPreview(o).text.indexOf('Recent results') < 0);
    storage.write('sessions', [finished(Date.UTC(2026, 10, 2, 12), 'Push', [['Bench Press', [[95, 8], [100, 6]]]])]);
    const p = core.getAdjustRequestPreview(o);
    assertEqual(p.includesRecentResults, true);
    assertTrue(p.text.indexOf('Bench Press: best 100 lb x 6') >= 0, p.text);
  });
})();
