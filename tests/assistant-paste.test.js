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
})();
