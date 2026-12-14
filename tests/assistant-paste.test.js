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
})();
