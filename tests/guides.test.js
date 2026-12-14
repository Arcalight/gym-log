/* Exercise Guide through the core's public operations: in-memory storage, canned FAKE assistant. No network. */
(function () {
  const GOOD = { equipment: 'A flat bench with a rack.', setup: 'Lie back, feet flat.', steps: ['Lower the bar to your chest.', 'Press it back up.'],
    mistakes: ['Bouncing the bar'], easier: 'Machine Chest Press' };
  const fake = (reply) => {
    const calls = [];
    return { calls, async complete(req) { calls.push(req); const r = typeof reply === 'function' ? reply(req, calls.length) : reply;
      if (r instanceof Error) throw r; return typeof r === 'string' ? r : JSON.stringify(r); } };
  };
  const failure = (kind) => Object.assign(new Error('fake ' + kind), { kind });
  function setup(reply, opts) {
    const storage = GymLog.createMemoryStorage();
    const assistant = fake(reply);
    const core = GymLog.createCore({ storage, assistant });
    if (!opts || opts.key !== false) core.setApiKey('sk-ant-fake-key-1234');
    return { storage, assistant, core };
  }

  test('every Exercise in the starter plan has a built-in guide that needs no key', () => {
    const { core, assistant } = setup(GOOD, { key: false });
    const names = [];
    core.getWorkoutPlan().days.forEach((d) => d.exercises.forEach((x) => names.push(x.name)));
    assertEqual(names.length, 12);
    names.forEach((n) => {
      const g = core.getExerciseGuide(n);
      assertTrue(g && g.steps.length >= 2 && g.mistakes.length >= 1 && g.setup && g.equipment && g.easier, 'complete guide for ' + n);
      assertEqual(g.source, 'built-in');
    });
    assertEqual(assistant.calls.length, 0);
  });

  test('a guide is found whatever the case or spacing of the name', () => {
    const { core } = setup(GOOD);
    assertEqual(core.getExerciseGuide('  bench   PRESS ').steps, core.getExerciseGuide('Bench Press').steps);
    assertEqual(core.getExerciseGuide('Zottman Curl'), null);
  });

  test('the Watch a video and See photos links search for the exact Exercise name', () => {
    const { core } = setup(GOOD);
    const l = core.getExerciseGuideLinks('Incline DB Press');
    assertEqual(l.video, 'https://www.youtube.com/results?search_query=Incline%20DB%20Press%20exercise%20form');
    assertEqual(l.photos, 'https://www.google.com/search?tbm=isch&q=Incline%20DB%20Press%20exercise');
  });

  test('opening an Exercise with no guide asks Claude once, shows a validated guide and keeps it', async () => {
    const { core, assistant } = setup(GOOD);
    const r = await core.fetchExerciseGuide('Zottman Curl');
    assertEqual(r.status, 'ok');
    assertEqual(r.guide.steps, GOOD.steps);
    assertEqual(core.getExerciseGuide('zottman curl').source, 'claude');
    assertEqual(assistant.calls.length, 1);
    assertTrue(assistant.calls[0].user.indexOf('Zottman Curl') >= 0, 'asks about that Exercise');
    assertTrue(!!assistant.calls[0].schema, 'sends a schema');
    const again = await core.fetchExerciseGuide('Zottman Curl');
    assertEqual(again.status, 'ok');
    assertEqual(assistant.calls.length, 1, 'kept, not asked again');
  });

  test('a stored guide survives a new core on the same storage (works offline)', async () => {
    const { core, storage } = setup(GOOD);
    await core.fetchExerciseGuide('Zottman Curl');
    const again = GymLog.createCore({ storage, assistant: fake(failure('network')) });
    assertEqual(again.getExerciseGuide('Zottman Curl').easier, 'Machine Chest Press');
    assertEqual((await again.fetchExerciseGuide('Zottman Curl')).status, 'ok');
  });

  test('a built-in guide is never sent to Claude', async () => {
    const { core, assistant } = setup(GOOD);
    assertEqual((await core.fetchExerciseGuide('Bench Press')).status, 'ok');
    assertEqual(assistant.calls.length, 0);
  });

  test('without a key, or when the call fails, the person gets a clear error and nothing is stored', async () => {
    const nokey = setup(GOOD, { key: false });
    const r = await nokey.core.fetchExerciseGuide('Zottman Curl');
    assertEqual([r.status, r.kind], ['error', 'no-key']);
    assertTrue(/API key/.test(r.message) && /Settings/.test(r.message), 'says what to do');
    assertEqual(nokey.assistant.calls.length, 0);
    for (const kind of ['auth', 'rate-limit', 'server', 'network', 'refused', 'cut-off', 'bad-response']) {
      const { core, assistant } = setup(failure(kind));
      const e = await core.fetchExerciseGuide('Zottman Curl');
      assertEqual([e.status, e.kind], ['error', kind]);
      assertTrue(e.message.length > 10, 'message for ' + kind);
      assertEqual(core.getExerciseGuide('Zottman Curl'), null);
    }
    assertEqual((await setup(failure('network')).core.fetchExerciseGuide('Zottman Curl')).kind, 'network');
    assertTrue(/offline/i.test((await setup(failure('network')).core.fetchExerciseGuide('x')).message), 'mentions offline');
  });

  const BAD = {
    'not JSON': 'Sure, here is a guide',
    'wrong shape': { how: 'lift' },
    'no steps': Object.assign({}, GOOD, { steps: [] }),
    'steps not strings': Object.assign({}, GOOD, { steps: [1, 2] }),
    'empty setup': Object.assign({}, GOOD, { setup: '  ' }),
    'no mistakes': Object.assign({}, GOOD, { mistakes: [] }),
    'huge text': Object.assign({}, GOOD, { setup: 'x'.repeat(5000) }),
    'too many steps': Object.assign({}, GOOD, { steps: new Array(30).fill('Do it.') }),
  };
  Object.keys(BAD).forEach((why) => test('an unusable guide from Claude is rejected and not stored: ' + why, async () => {
    const { core } = setup(BAD[why]);
    const r = await core.fetchExerciseGuide('Zottman Curl');
    assertEqual([r.status, r.kind], ['error', 'invalid']);
    assertEqual(core.getExerciseGuide('Zottman Curl'), null);
  }));

  test('a guide is cleaned before it is stored', async () => {
    const { core } = setup(Object.assign({}, GOOD, { setup: '  Lie   back. ', extra: 'ignored', steps: [' One. ', 'Two.'] }));
    const r = await core.fetchExerciseGuide('Zottman Curl');
    assertEqual(r.guide.setup, 'Lie back.');
    assertEqual(r.guide.steps, ['One.', 'Two.']);
    assertEqual(Object.keys(r.guide).sort(), ['easier', 'equipment', 'mistakes', 'setup', 'source', 'steps']);
  });

  test('two opens at once for the same Exercise make one request', async () => {
    const { core, assistant } = setup(GOOD);
    const [a, b] = await Promise.all([core.fetchExerciseGuide('Zottman Curl'), core.fetchExerciseGuide('zottman curl')]);
    assertEqual([a.status, b.status], ['ok', 'ok']);
    assertEqual(assistant.calls.length, 1);
  });

  // ---- batched background request after a plan is accepted ----
  const batch = (names) => ({ guides: names.map((n) => Object.assign({ name: n }, GOOD)) });

  test('missing guides are requested in ONE call; built-in and stored ones are left out', async () => {
    const { core, assistant } = setup((req) => batch(['Seated Row', 'Goblet Squat']));
    await core.fetchExerciseGuide('Zottman Curl'); // not used by the batch reply; replies are canned
    assistant.calls.length = 0;
    const r = await core.requestMissingGuides(['Bench Press', 'Seated Row', 'goblet squat', 'Zottman Curl']);
    assertEqual(assistant.calls.length, 1);
    assertTrue(assistant.calls[0].user.indexOf('Seated Row') >= 0 && assistant.calls[0].user.indexOf('Bench Press') < 0, 'only the missing ones');
    assertEqual(r.status, 'ok');
    assertEqual(core.getExerciseGuide('Seated Row').source, 'claude');
    assertEqual(core.getExerciseGuide('Goblet Squat').source, 'claude');
  });

  test('with nothing missing no call is made', async () => {
    const { core, assistant } = setup(GOOD);
    const r = await core.requestMissingGuides(['Bench Press', 'Face Pull']);
    assertEqual(assistant.calls.length, 0);
    assertEqual(r.status, 'ok');
  });

  test('a failed or bad batch is silent: it reports an error status, stores nothing and never throws', async () => {
    const a = setup(failure('network'));
    assertEqual((await a.core.requestMissingGuides(['Seated Row'])).status, 'error');
    assertEqual(a.core.getExerciseGuide('Seated Row'), null);
    const b = setup({ guides: 'nope' });
    assertEqual((await b.core.requestMissingGuides(['Seated Row'])).status, 'error');
    const c = setup(GOOD, { key: false });
    assertEqual((await c.core.requestMissingGuides(['Seated Row'])).status, 'error');
    assertEqual(c.assistant.calls.length, 0);
  });

  test('in a batch, good guides are kept and bad or unrequested ones are dropped; opening one later retries', async () => {
    const reply = { guides: [Object.assign({ name: 'Seated Row' }, GOOD), Object.assign({ name: 'Goblet Squat' }, GOOD, { steps: [] }), Object.assign({ name: 'Unasked' }, GOOD)] };
    const { core, assistant } = setup((req, n) => (n === 1 ? reply : Object.assign({}, GOOD)));
    await core.requestMissingGuides(['Seated Row', 'Goblet Squat']);
    assertEqual(core.getExerciseGuide('Seated Row').source, 'claude');
    assertEqual(core.getExerciseGuide('Goblet Squat'), null);
    assertEqual(core.getExerciseGuide('Unasked'), null);
    assertEqual((await core.fetchExerciseGuide('Goblet Squat')).status, 'ok');
    assertEqual(assistant.calls.length, 2);
  });

  test('a batch is still ONE call and asks for at most 12 guides; the rest are written when opened', async () => {
    const names = []; for (let i = 0; i < 20; i++) names.push('Move ' + i);
    const { core, assistant } = setup((req) => ({ guides: [] }));
    await core.requestMissingGuides(names);
    assertEqual(assistant.calls.length, 1);
    assertTrue(assistant.calls[0].user.indexOf('Move 11') >= 0 && assistant.calls[0].user.indexOf('Move 12') < 0, 'first 12 only');
  });

  // ---- backup ----
  test('stored guides are in the backup and a round trip restores them', async () => {
    const { core } = setup(GOOD);
    await core.fetchExerciseGuide('Zottman Curl');
    const file = JSON.stringify(core.exportBackup());
    const fresh = GymLog.createCore({ storage: GymLog.createMemoryStorage() });
    assertEqual(fresh.importBackup(file).ok, true);
    assertEqual(fresh.getExerciseGuide('Zottman Curl').steps, GOOD.steps);
  });

  test('a backup made before guides existed still imports', () => {
    const file = GymLog.createCore({ storage: GymLog.createMemoryStorage() }).exportBackup();
    delete file.data.exerciseGuides;
    const fresh = GymLog.createCore({ storage: GymLog.createMemoryStorage() });
    assertEqual(fresh.importBackup(file).ok, true);
  });

  const badBackup = (why, mutate) => test('a backup with damaged guides is rejected and changes nothing: ' + why, async () => {
    const { core } = setup(GOOD);
    await core.fetchExerciseGuide('Zottman Curl');
    const file = core.exportBackup();
    mutate(file.data.exerciseGuides);
    const other = setup(GOOD).core;
    const r = other.importBackup(JSON.stringify(file));
    assertEqual(r.ok, false);
    assertTrue(/exerciseGuides/.test(r.message), 'names the section');
    assertEqual(other.getExerciseGuide('Zottman Curl'), null);
  });
  badBackup('steps missing', (g) => { g['zottman curl'].steps = []; });
  badBackup('steps not text', (g) => { g['zottman curl'].steps = [4]; });
  badBackup('guide not an object', (g) => { g['zottman curl'] = 'hi'; });
  badBackup('empty setup', (g) => { g['zottman curl'].setup = ''; });
  test('a backup whose guides are a list is rejected', () => {
    const file = GymLog.createCore({ storage: GymLog.createMemoryStorage() }).exportBackup();
    file.data.exerciseGuides = [1];
    assertEqual(GymLog.createCore({ storage: GymLog.createMemoryStorage() }).importBackup(file).ok, false);
  });

  // Renaming an Exercise keeps its Claude-written guide (guides are keyed by name).
  const DAY = 'day-push';
  const other = Object.assign({}, GOOD, { equipment: 'A different guide.' });
  const withCustom = async (reply) => {
    const t = setup(reply);
    const added = t.core.addExercise(DAY, 'Zottman Curl');
    await t.core.fetchExerciseGuide('Zottman Curl');
    t.calls = t.assistant.calls.length;
    return Object.assign(t, { id: added.id });
  };

  test('renaming an Exercise copies its stored guide to the new name and keeps the old one', async () => {
    const t = await withCustom(GOOD);
    t.core.renameExercise(t.id, 'Rotating Curl');
    assertEqual(t.core.getExerciseGuide('Rotating Curl').equipment, GOOD.equipment);
    assertEqual(t.core.getExerciseGuide('Rotating Curl').source, 'claude');
    assertEqual(t.core.getExerciseGuide('zottman curl').source, 'claude');
    assertEqual(t.assistant.calls.length, t.calls, 'no Claude call is made');
  });

  test('renaming onto a name that already has a guide keeps the target\'s guide', async () => {
    const t = await withCustom((req) => (/Rotating/.test(req.user) ? other : GOOD));
    await t.core.fetchExerciseGuide('Rotating Curl');
    t.core.renameExercise(t.id, 'rotating  curl');
    assertEqual(t.core.getExerciseGuide('Rotating Curl').equipment, 'A different guide.');
  });

  test('renaming an Exercise that has no stored guide leaves the new name without one, and asks nothing', () => {
    const t = setup(GOOD);
    const added = t.core.addExercise(DAY, 'Zottman Curl');
    t.core.renameExercise(added.id, 'Rotating Curl');
    assertEqual(t.core.getExerciseGuide('Rotating Curl'), null);
    const bench = t.core.getWorkoutPlan().days[0].exercises[0];
    t.core.renameExercise(bench.id, 'Flat Bench');
    assertEqual(t.core.getExerciseGuide('Flat Bench'), null, 'built-in guides are not copied');
    assertEqual(t.core.getExerciseGuide('Bench Press').source, 'built-in');
    assertEqual(t.assistant.calls.length, 0);
  });
})();
