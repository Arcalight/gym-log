/* "Build my plan with Claude" through the core's public operations: in-memory storage, canned FAKE assistant adapter.
   No test here touches the network; the real adapter has its own test file with an injected fetch fake. */
(function () {
  const GOOD = {
    days: [
      { name: 'Upper', exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }, { name: 'Seated Row', sets: 3, reps: 10, weight: 70 }] },
      { name: 'Lower', exercises: [{ name: 'Goblet Squat', sets: 3, reps: 10, weight: 35 }] },
    ],
  };
  // The fake adapter: returns canned reply text (or throws a canned failure) and records what it was asked.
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
  function setup(reply, opts) {
    const storage = GymLog.createMemoryStorage();
    const assistant = fakeAssistant(reply);
    const core = GymLog.createCore({ storage, assistant });
    if (!opts || opts.key !== false) core.setApiKey('sk-ant-fake-key-1234');
    return { storage, assistant, core };
  }

  test('asking Claude for a plan returns a proposal and leaves the Workout Plan alone', async () => {
    const { core } = setup(GOOD);
    const before = core.getWorkoutPlan();
    const r = await core.proposePlan({});
    assertEqual(r.status, 'ok');
    assertEqual(r.proposal.days.map((d) => d.name), ['Upper', 'Lower']);
    assertEqual(r.proposal.days[0].exercises[0], { name: 'Bench Press', sets: 3, reps: 8, weight: 95 });
    assertEqual(core.getWorkoutPlan(), before);
  });

  test('without an API key nothing is sent and the person is told to add one', async () => {
    const { core, assistant } = setup(GOOD, { key: false });
    const r = await core.proposePlan({});
    assertEqual([r.status, r.kind], ['error', 'no-key']);
    assertTrue(/API key/.test(r.message) && /Settings/.test(r.message), 'says what to do');
    assertEqual(assistant.calls.length, 0);
  });

  const day = (exercises) => ({ name: 'Day', exercises });
  const exr = (o) => Object.assign({ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }, o);
  const BAD = {
    'not JSON at all': 'Sure! Here is your plan: push, pull, legs.',
    'JSON with an unexpected shape': { workout: 'push' },
    'no Workout Days': { days: [] },
    'a Workout Day with no Exercises': { days: [day([])] },
    'a Workout Day with no name': { days: [{ name: '  ', exercises: [exr()] }] },
    'an Exercise with no name': { days: [day([exr({ name: '' })])] },
    'zero sets': { days: [day([exr({ sets: 0 })])] },
    'negative reps': { days: [day([exr({ reps: -8 })])] },
    'fractional sets': { days: [day([exr({ sets: 2.5 })])] },
    'text instead of a number': { days: [day([exr({ weight: 'heavy' })])] },
    'negative weight': { days: [day([exr({ weight: -5 })])] },
    'a weight no one lifts': { days: [day([exr({ weight: 5000 })])] },
    'an absurd number of sets': { days: [day([exr({ sets: 40 })])] },
    'an absurd number of reps': { days: [day([exr({ reps: 500 })])] },
    'too many Workout Days': { days: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ name: 'D' + i, exercises: [exr()] })) },
    'too many Exercises in a day': { days: [day(Array.from({ length: 16 }, (_, i) => exr({ name: 'Move ' + i })))] },
    'the same Exercise twice in a day': { days: [day([exr(), exr({ name: 'bench press' })])] },
  };
  Object.keys(BAD).forEach((what) => {
    test('a reply with ' + what + ' is rejected: nothing changes and the person sees a clear error', async () => {
      const { core } = setup(BAD[what]);
      const before = core.getWorkoutPlan();
      const r = await core.proposePlan({});
      assertEqual([r.status, r.kind], ['error', 'invalid']);
      assertTrue(r.message.length > 20 && /try again|Regenerate/i.test(r.message), 'explains what to do: ' + r.message);
      assertEqual(core.getWorkoutPlan(), before);
      assertEqual(core.getPendingPlan(), null);
    });
  });

  test('a reply that is good is kept as the pending proposal until accepted or cancelled', async () => {
    const { core } = setup(GOOD);
    assertEqual(core.getPendingPlan(), null);
    await core.proposePlan({});
    assertEqual(core.getPendingPlan().days.length, 2);
  });

  const FAILURES = {
    auth: /key/i, 'rate-limit': /wait|minute/i, server: /later/i, network: /offline|internet|connection/i,
    refused: /declin/i, 'cut-off': /too long|try again/i, 'bad-response': /try again/i,
  };
  Object.keys(FAILURES).forEach((kind) => {
    test('when the assistant fails with "' + kind + '" the person gets a plain explanation and nothing changes', async () => {
      const { core } = setup(failure(kind));
      const before = core.getWorkoutPlan();
      const r = await core.proposePlan({});
      assertEqual([r.status, r.kind], ['error', kind]);
      assertTrue(FAILURES[kind].test(r.message), 'message for ' + kind + ': ' + r.message);
      assertTrue(r.message.indexOf('fake') < 0, 'does not leak adapter internals');
      assertEqual(core.getWorkoutPlan(), before);
      assertEqual(core.getPendingPlan(), null);
    });
  });

  test('an unexpected failure is reported as an error, never thrown', async () => {
    const { core } = setup(new Error('boom'));
    const r = await core.proposePlan({});
    assertEqual([r.status, r.kind], ['error', 'unknown']);
  });

  test('a failed Regenerate keeps the proposal the person was looking at', async () => {
    const { core } = setup((req, n) => (n === 1 ? GOOD : failure('network')));
    await core.proposePlan({});
    const r = await core.proposePlan({ feedback: 'shorter' });
    assertEqual(r.status, 'error');
    assertEqual(core.getPendingPlan().days.length, 2);
  });

  const sessionOf = (id, finishedAt, dayName, exs) => ({
    id, status: 'finished', startedAt: finishedAt - 3600000, finishedAt, dayId: 'day-x', dayName,
    exercises: exs.map(([name, sets]) => ({ exerciseId: 'ex-' + name, name, target: { sets: 3, reps: 8, weight: 100 }, sets: sets.map(([weight, reps]) => ({ weight, reps })) })),
  });

  test('what is sent: the exact message the person was shown, the Profile and note in it, the key nowhere in it', async () => {
    const { core, assistant } = setup(GOOD);
    core.saveProfile({ age: 52, goal: 'Get stronger', injuries: 'Left shoulder pain overhead', equipment: ['Dumbbells', 'Bands'],
      trainingFrequency: { kind: 'daysPerWeek', days: 3 }, timePerWorkoutMin: 45, weightLb: 190,
      background: { experience: 'intermediate', lastTrainedRegularly: '2019', currentCondition: 'Out of shape, returning' } });
    const shown = core.getPlanRequestPreview({ note: 'I like machines' });
    await core.proposePlan({ note: 'I like machines' });
    const sent = assistant.calls[0];
    assertEqual(sent.user, shown.text);
    ['52', 'Get stronger', 'Left shoulder pain overhead', 'Dumbbells', 'Bands', '3 days a week', '45 minutes', '190 lb', 'intermediate', '2019', 'Out of shape, returning', 'I like machines']
      .forEach((s) => assertTrue(sent.user.indexOf(s) >= 0, 'message includes ' + s));
    assertTrue(sent.user.indexOf('sk-ant-fake-key-1234') < 0 && shown.text.indexOf('1234') < 0, 'the key is never in the message');
    assertEqual(sent.apiKey, 'sk-ant-fake-key-1234');
    assertEqual(sent.model, 'sonnet-5.5');
  });

  test('the chosen model in Settings is what the adapter is asked to use', async () => {
    const { core, assistant } = setup(GOOD);
    core.setModel('haiku-5.5');
    await core.proposePlan({});
    assertEqual(assistant.calls[0].model, 'haiku-5.5');
  });

  test('the instructions say weights are suggestions in pounds, ask for the plan JSON, and ask for caution for returning lifters', async () => {
    const { core, assistant } = setup(GOOD);
    await core.proposePlan({});
    const sys = assistant.calls[0].system;
    assertTrue(/suggest/i.test(sys) && /pounds/i.test(sys) && /JSON/.test(sys), 'suggestions, pounds, JSON');
    assertTrue(/conservative/i.test(sys) && /injur/i.test(sys), 'conservative and injury aware');
    assertEqual(assistant.calls[0].schema.required, ['days']);
  });

  test('an empty Profile still sends something sensible and says nothing was filled in', () => {
    const { core } = setup(GOOD);
    const p = core.getPlanRequestPreview({});
    assertTrue(/not filled in|no profile/i.test(p.text), p.text);
    assertEqual(p.includesRecentResults, false);
  });

  test('recent results are sent only when finished Sessions exist', () => {
    const { storage, core } = setup(GOOD);
    assertEqual(core.getPlanRequestPreview({}).includesRecentResults, false);
    assertTrue(core.getPlanRequestPreview({}).text.indexOf('Recent results') < 0);
    storage.write('sessions', [
      { id: 'a', status: 'active', startedAt: 1, dayId: 'd', dayName: 'Active Day', exercises: [{ exerciseId: 'q', name: 'Curl', target: {}, sets: [{ weight: 20, reps: 10 }] }] },
    ]);
    assertEqual(core.getPlanRequestPreview({}).includesRecentResults, false, 'an unfinished Session does not count');
    storage.write('sessions', [sessionOf('s1', Date.UTC(2026, 10, 2, 12), 'Push', [['Bench Press', [[95, 8], [100, 6]]], ['Skipped Move', []]])]);
    const p = core.getPlanRequestPreview({});
    assertEqual(p.includesRecentResults, true);
    assertTrue(p.text.indexOf('Recent results') >= 0 && p.text.indexOf('2026-11-02') >= 0, p.text);
    assertTrue(p.text.indexOf('Bench Press: best 100 lb x 6') >= 0 && p.text.indexOf('Best Set of each Exercise') >= 0, 'Best Set of each Exercise');
    assertTrue(!/volume/i.test(p.text), 'no Volume sent');
    assertTrue(p.text.indexOf('Skipped Move') < 0, 'Exercises with no Sets are left out');
    assertTrue(p.text.indexOf('Active Day') < 0);
  });

  test('only the five most recent finished Sessions are summarised', () => {
    const { storage, core } = setup(GOOD);
    storage.write('sessions', [1, 2, 3, 4, 5, 6, 7].map((i) => sessionOf('s' + i, Date.UTC(2026, 0, i, 12), 'Day' + i, [['Row', [[50 + i, 10]]]])));
    const t = core.getPlanRequestPreview({}).text;
    assertTrue(t.indexOf('Day7') >= 0 && t.indexOf('Day3') >= 0 && t.indexOf('Day2') < 0 && t.indexOf('Day1') < 0, t);
  });

  test('Regenerate sends the feedback with the Profile and the plan being commented on', async () => {
    const { core, assistant } = setup(GOOD);
    core.saveProfile({ goal: 'Get stronger' });
    await core.proposePlan({});
    const shown = core.getPlanRequestPreview({ feedback: 'Fewer exercises, no squats' });
    await core.proposePlan({ feedback: 'Fewer exercises, no squats' });
    const u = assistant.calls[1].user;
    assertEqual(u, shown.text);
    assertTrue(u.indexOf('Fewer exercises, no squats') >= 0 && u.indexOf('Get stronger') >= 0, 'feedback and Profile');
    assertTrue(u.indexOf('Goblet Squat') >= 0, 'the previous proposal is included so the feedback makes sense');
    assertTrue(assistant.calls[0].user.indexOf('Fewer exercises') < 0 && assistant.calls[0].user.indexOf('Goblet Squat') < 0);
  });

  test('accepting replaces the Workout Plan with the proposal', async () => {
    const { core } = setup(GOOD);
    await core.proposePlan({});
    core.acceptPendingPlan();
    const plan = core.getWorkoutPlan();
    assertEqual(plan.days.map((d) => d.name), ['Upper', 'Lower']);
    assertEqual(plan.days[0].exercises.map((x) => [x.name, x.sets, x.reps, x.weight]), [['Bench Press', 3, 8, 95], ['Seated Row', 3, 10, 70]]);
    assertEqual(core.getPendingPlan(), null);
    plan.days.forEach((d) => { assertTrue(typeof d.id === 'string' && d.id.length > 0); d.exercises.forEach((x) => assertTrue(typeof x.id === 'string' && x.id.length > 0)); });
  });

  test('accepting with nothing proposed is refused', () => {
    const { core } = setup(GOOD);
    let threw = false;
    try { core.acceptPendingPlan(); } catch (e) { threw = true; }
    assertTrue(threw);
  });

  test('Exercises whose name matches the library keep their id; new ones get new unique ids', async () => {
    const { core } = setup(GOOD);
    const benchId = core.getWorkoutPlan().days[0].exercises[0].id;      // starter plan has Bench Press
    const lib = core.getExerciseLibrary();
    await core.proposePlan({});
    core.acceptPendingPlan();
    const ex = core.getWorkoutPlan().days.flatMap((d) => d.exercises);
    assertEqual(ex.find((x) => x.name === 'Bench Press').id, benchId, 'matched by name, ignoring case');
    const fresh = ex.filter((x) => x.name !== 'Bench Press');
    fresh.forEach((x) => assertTrue(!lib.some((l) => l.id === x.id), x.name + ' is new'));
    assertEqual(new Set(ex.map((x) => x.id)).size, ex.length, 'ids are unique');
  });

  test('case and spacing do not stop a name matching the library', async () => {
    const { core } = setup({ days: [{ name: 'Only', exercises: [{ name: '  bench   PRESS ', sets: 3, reps: 8, weight: 95 }] }] });
    const benchId = core.getWorkoutPlan().days[0].exercises[0].id;
    await core.proposePlan({});
    core.acceptPendingPlan();
    const x = core.getWorkoutPlan().days[0].exercises[0];
    assertEqual([x.id, x.name], [benchId, 'Bench Press']);
  });

  test('Exercises from the replaced plan stay in the library so history stays linked', async () => {
    const { core } = setup(GOOD);
    await core.proposePlan({});
    core.acceptPendingPlan();
    const names = core.getExerciseLibrary().map((l) => l.name);
    assertTrue(names.indexOf('Back Squat') >= 0 && names.indexOf('Goblet Squat') >= 0, names.join());
  });

  test('a Session can still be started from the new plan after accepting', async () => {
    const { core } = setup(GOOD);
    await core.proposePlan({});
    core.acceptPendingPlan();
    const s = core.startSession(core.getWorkoutPlan().days[1].id);
    assertEqual(s.dayName, 'Lower');
  });

  test('cancelling drops the proposal and changes nothing', async () => {
    const { core } = setup(GOOD);
    const before = core.getWorkoutPlan();
    await core.proposePlan({});
    core.cancelPendingPlan();
    assertEqual(core.getPendingPlan(), null);
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(core.canUndoPlanReplacement(), false);
  });

  test('Undo restores the previous plan exactly, once', async () => {
    const { core } = setup(GOOD);
    const before = core.getWorkoutPlan();
    assertEqual(core.canUndoPlanReplacement(), false);
    await core.proposePlan({});
    core.acceptPendingPlan();
    assertEqual(core.canUndoPlanReplacement(), true);
    core.undoPlanReplacement();
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(core.canUndoPlanReplacement(), false);
    let threw = false;
    try { core.undoPlanReplacement(); } catch (e) { threw = true; }
    assertTrue(threw, 'a second Undo has nothing to restore');
  });

  test('one level of undo: accepting twice keeps only the plan before the latest replacement', async () => {
    const second = { days: [{ name: 'Third', exercises: [{ name: 'Leg Press', sets: 3, reps: 12, weight: 100 }] }] };
    const { core } = setup((req, n) => (n === 1 ? GOOD : second));
    await core.proposePlan({}); core.acceptPendingPlan();
    const afterFirst = core.getWorkoutPlan();
    await core.proposePlan({}); core.acceptPendingPlan();
    core.undoPlanReplacement();
    assertEqual(core.getWorkoutPlan(), afterFirst);
    assertEqual(core.canUndoPlanReplacement(), false);
  });

  test('Undo is offered only while the plan is still the one Claude gave; editing it afterwards withdraws Undo', async () => {
    const { core } = setup(GOOD);
    await core.proposePlan({});
    core.acceptPendingPlan();
    core.addWorkoutDay('Extra');
    assertEqual(core.canUndoPlanReplacement(), false, 'later edits would be lost by undo');
  });

  test('the previous plan and Undo survive reopening the app', async () => {
    const { storage, core } = setup(GOOD);
    const before = core.getWorkoutPlan();
    await core.proposePlan({});
    core.acceptPendingPlan();
    const reopened = GymLog.createCore({ storage, assistant: fakeAssistant(GOOD) });
    assertEqual(reopened.canUndoPlanReplacement(), true);
    reopened.undoPlanReplacement();
    assertEqual(reopened.getWorkoutPlan(), before);
  });
})();
