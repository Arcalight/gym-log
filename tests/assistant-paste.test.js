/* No-key fallback through the core's public operations: Copy my context and Paste plan.
   In-memory storage, no assistant adapter at all (these paths never call Claude). */
(function () {
  const GOOD = {
    days: [
      { name: 'Upper', exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }, { name: 'Seated Row', sets: 3, reps: 10, weight: 70 }] },
      { name: 'Lower', exercises: [{ name: 'Goblet Squat', sets: 3, reps: 10, weight: 35 }] },
    ],
  };
  const setup = () => {
    const storage = GymLog.createMemoryStorage();
    return { storage, core: GymLog.createCore({ storage }) };
  };

  test('pasting a plain JSON reply shows a proposal and leaves the Workout Plan alone', () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    const r = core.pastePlan(JSON.stringify(GOOD));
    assertEqual(r.status, 'ok');
    assertEqual(r.proposal.days.map((d) => d.name), ['Upper', 'Lower']);
    assertEqual(core.getPendingPlan().days.length, 2);
    assertEqual(core.getWorkoutPlan(), before);
  });
  test('a reply with chatty prose around a ```json code fence is still understood', () => {
    const { core } = setup();
    const reply = 'Sure! Here is your plan:\n\n```json\n' + JSON.stringify(GOOD, null, 2) + '\n```\n\nLet me know if you want changes {with braces}.';
    const r = core.pastePlan(reply);
    assertEqual(r.status, 'ok');
    assertEqual(r.proposal.days[0].exercises[0], { name: 'Bench Press', sets: 3, reps: 8, weight: 95 });
  });

  test('a reply with prose and no code fence is still understood, braces inside names do not confuse it', () => {
    const { core } = setup();
    const tricky = { days: [{ name: 'Day {A}', exercises: [{ name: 'Curl "EZ"', sets: 3, reps: 10, weight: 20 }] }] };
    const r = core.pastePlan('Here you go: ' + JSON.stringify(tricky) + ' Enjoy!');
    assertEqual(r.status, 'ok');
    assertEqual(r.proposal.days[0].name, 'Day {A}');
  });

  function assertNothingChanged(core, before, r, kind, words) {
    assertEqual([r.status, r.kind], ['error', kind]);
    assertTrue(words.test(r.message), 'message was: ' + r.message);
    assertEqual(core.getWorkoutPlan(), before);
    assertEqual(core.getPendingPlan(), null);
  }

  test('an empty paste or text with no plan in it changes nothing and says no plan was found', () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    assertNothingChanged(core, before, core.pastePlan('   '), 'no-plan', /nothing was pasted/i);
    assertNothingChanged(core, before, core.pastePlan('I cannot help with that, sorry.'), 'no-plan', /no plan found/i);
  });

  test('broken JSON changes nothing and says the plan could not be read', () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    const cutOff = JSON.stringify(GOOD).slice(0, 60);
    assertNothingChanged(core, before, core.pastePlan('```json\n' + cutOff), 'unreadable', /cut off|incomplete|could not be read/i);
  });

  const withDays = (days) => JSON.stringify({ days });
  const ex = (o) => Object.assign({ name: 'Bench Press', sets: 3, reps: 8, weight: 95 }, o);
  const INVALID = [
    ['an object with no days', '{"plan": 1}', /no workout days/i],
    ['an empty list of days', withDays([]), /no workout days/i],
    ['more than seven days', withDays([1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ name: 'D' + n, exercises: [ex()] }))), /at most 7/i],
    ['a day with no exercises', withDays([{ name: 'A', exercises: [ex()] }, { name: 'B', exercises: [] }]), /day 2.*no exercises/i],
    ['a day with no name', withDays([{ name: ' ', exercises: [ex()] }]), /day 1.*name/i],
    ['too many exercises in a day', withDays([{ name: 'A', exercises: Array.from({ length: 13 }, (_, i) => ex({ name: 'E' + i })) }]), /day 1.*more than 12/i],
    ['the same exercise twice in a day', withDays([{ name: 'A', exercises: [ex(), ex({ name: 'bench  press' })] }]), /day 1.*bench press.*twice/i],
    ['sets that are not a whole number', withDays([{ name: 'A', exercises: [ex({ sets: 2.5 })] }]), /day 1.*bench press.*sets/i],
    ['reps missing', withDays([{ name: 'A', exercises: [ex({ reps: undefined })] }]), /bench press.*reps/i],
    ['a weight written as text', withDays([{ name: 'A', exercises: [ex({ weight: '95 lb' })] }]), /bench press.*weight.*pounds/i],
    ['a negative weight', withDays([{ name: 'A', exercises: [ex({ weight: -5 })] }]), /bench press.*weight/i],
  ];
  INVALID.forEach(([what, pasted, words]) => test('an invalid paste (' + what + ') changes nothing and says what is wrong', () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    assertNothingChanged(core, before, core.pastePlan(pasted), 'invalid', words);
  }));

  test('a bad paste leaves an earlier valid proposal as it was', () => {
    const { core } = setup();
    core.pastePlan(JSON.stringify(GOOD));
    core.pastePlan(withDays([{ name: 'A', exercises: [] }]));
    assertEqual(core.getPendingPlan().days.map((d) => d.name), ['Upper', 'Lower']);
  });

  test('accepting a pasted plan replaces the Workout Plan, reuses ids by name, and Undo restores the old plan', () => {
    const { core } = setup();
    const old = core.getWorkoutPlan();
    const oldEx = old.days[0].exercises[0];
    const pasted = { days: [{ name: 'Mine', exercises: [{ name: oldEx.name.toUpperCase(), sets: 4, reps: 6, weight: 50 }] }] };
    core.pastePlan('```json\n' + JSON.stringify(pasted) + '\n```');
    core.acceptPendingPlan();
    const now = core.getWorkoutPlan();
    assertEqual(now.days.map((d) => d.name), ['Mine']);
    assertEqual(now.days[0].exercises[0].id, oldEx.id);
    assertEqual(core.getPendingPlan(), null);
    assertTrue(core.canUndoPlanReplacement(), 'Undo is offered');
    core.undoPlanReplacement();
    assertEqual(core.getWorkoutPlan(), old);
  });

  test('cancelling a pasted proposal changes nothing', () => {
    const { core } = setup();
    const before = core.getWorkoutPlan();
    core.pastePlan(JSON.stringify(GOOD));
    core.cancelPendingPlan();
    assertEqual(core.getPendingPlan(), null);
    assertEqual(core.getWorkoutPlan(), before);
    assertTrue(!core.canUndoPlanReplacement(), 'no Undo for a cancelled paste');
  });

  // ---- Copy my context ----
  test('Copy my context works with no API key and carries the instructions, the Profile and the exact reply format', () => {
    const { core } = setup();
    core.saveProfile({ age: 52, goal: 'Get stronger', injuries: 'Left shoulder pain overhead', equipment: ['Dumbbells'] });
    const c = core.copyMyContext({});
    ['strength coach', 'Left shoulder pain overhead', 'Dumbbells', 'Get stronger', 'Profile:'].forEach((s) => assertTrue(c.text.indexOf(s) >= 0, 'has ' + s));
    assertTrue(c.text.indexOf(JSON.stringify(GymLog.assistantPrompts.planSchema)) >= 0, 'the one schema, verbatim');
    assertTrue(/JSON only/.test(c.text) && /pounds/i.test(c.text), 'JSON only, pounds');
    assertEqual(typeof c.text, 'string');
  });

  test('the copied context contains the same request text that Build my plan sends', () => {
    const { core } = setup();
    core.saveProfile({ goal: 'Lose fat' });
    const sent = core.getPlanRequestPreview({ note: 'no running' }).text;
    assertTrue(core.copyMyContext({ note: 'no running' }).text.indexOf(sent) >= 0);
    assertTrue(core.copyMyContext({ note: 'no running' }).text.indexOf(GymLog.assistantPrompts.system.split('\n')[0]) >= 0, 'same instructions');
  });

  test('the copied context includes recent results only when finished Sessions exist, and says which', () => {
    const { storage, core } = setup();
    assertEqual(core.copyMyContext({}).includesRecentResults, false);
    assertTrue(core.copyMyContext({}).text.indexOf('Recent results') < 0);
    storage.write('sessions', [{ id: 's1', status: 'finished', startedAt: 1, finishedAt: Date.UTC(2026, 10, 2, 12), dayId: 'd', dayName: 'Push',
      exercises: [{ exerciseId: 'e', name: 'Bench Press', target: {}, sets: [{ weight: 100, reps: 6 }] }] }]);
    const c = core.copyMyContext({});
    assertEqual(c.includesRecentResults, true);
    assertTrue(c.text.indexOf('Bench Press: best 100 lb x 6') >= 0);
  });

  test('the copied context includes the current plan so the AI can build on it', () => {
    const { core } = setup();
    core.pastePlan(JSON.stringify(GOOD));
    core.acceptPendingPlan();
    const t = core.copyMyContext({}).text;
    assertTrue(t.indexOf('Upper: Bench Press 3x8 @ 95 lb; Seated Row 3x10 @ 70 lb') >= 0, t);
    assertTrue(t.indexOf('Lower: Goblet Squat 3x10 @ 35 lb') >= 0);
  });

  test('a copied context can be answered with the reply format it asks for: the schema example validates through Paste plan', () => {
    const { core } = setup();
    const t = core.copyMyContext({}).text;
    const example = t.match(/Example reply:\n([\s\S]*?)\n\n/);
    assertTrue(!!example, 'has an example reply');
    assertEqual(core.pastePlan(example[1]).status, 'ok');
  });
})();
