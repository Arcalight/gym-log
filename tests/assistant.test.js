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
})();
