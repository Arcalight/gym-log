/* Exercise types with Claude (plan, Adjust, paste fallback): validation, what is sent, what is applied. Fake assistant, no network. */
(function () {
function fakeAssistant(reply) {
  const calls = [];
  return { calls, async complete(req) { calls.push(req); return typeof reply === 'string' ? reply : JSON.stringify(reply); } };
}
function setup(reply) {
  const storage = GymLog.createMemoryStorage();
  const assistant = fakeAssistant(reply);
  const core = GymLog.createCore({ storage, assistant });
  core.setApiKey('sk-ant-fake-key-1234');
  return { storage, assistant, core };
}
const day = (exercises) => ({ days: [{ name: 'Day', exercises }] });
const W = { name: 'Bench Press', sets: 3, reps: 8, weight: 95 };
const T = (o) => Object.assign({ name: 'Plank', type: 'timed', sets: 3, seconds: 45 }, o);
const B = (o) => Object.assign({ name: 'Push-Up', type: 'bodyweight', sets: 3, reps: 12 }, o);
const ok = (core, ex) => core.pastePlan(JSON.stringify(day([ex])));

test('Claude plan: a reply without type is Weighted; typed Timed and Bodyweight Exercises are accepted as given', () => {
  const { core } = setup('');
  const r = core.pastePlan(JSON.stringify(day([W, T(), B(), Object.assign({ type: 'weighted' }, W, { name: 'Row' })])));
  assertEqual(r.status, 'ok');
  assertEqual(r.proposal.days[0].exercises.map((x) => [x.name, x.type, x.sets, x.reps, x.weight, x.seconds]), [
    ['Bench Press', undefined, 3, 8, 95, undefined], ['Plank', 'timed', 3, undefined, undefined, 45],
    ['Push-Up', 'bodyweight', 3, 12, undefined, undefined], ['Row', undefined, 3, 8, 95, undefined]]);
});

test('Claude plan: strict validation of type, seconds and forbidden fields; nothing changes on a bad reply', () => {
  const { core } = setup('');
  const before = core.getWorkoutPlan();
  const bad = {
    'unknown type': T({ type: 'cardio' }),
    'Timed without seconds': T({ seconds: undefined }),
    'Timed with 0 seconds': T({ seconds: 0 }),
    'Timed over 600 seconds': T({ seconds: 601 }),
    'Timed with fractional seconds': T({ seconds: 30.5 }),
    'Timed with reps': T({ reps: 10 }),
    'Timed with a weight': T({ weight: 20 }),
    'Bodyweight without reps': B({ reps: undefined }),
    'Bodyweight with a weight': B({ weight: 25 }),
    'Bodyweight with seconds': B({ seconds: 30 }),
    'Weighted with seconds': Object.assign({ seconds: 30 }, W),
    'Weighted without a weight': Object.assign({}, W, { weight: undefined }),
  };
  Object.keys(bad).forEach((k) => {
    const r = ok(core, bad[k]);
    assertEqual([k, r.status, r.kind], [k, 'error', 'invalid']);
  });
  assertEqual(core.getPendingPlan(), null);
  assertEqual(core.getWorkoutPlan(), before);
  assertEqual(ok(core, B({ weight: 0 })).status, 'ok', 'a zero weight on a Bodyweight Exercise is ignored');
  assertEqual(core.getPendingPlan().days[0].exercises[0].weight, undefined);
});

test('Claude plan: accepting keeps types and seconds in the plan and library; Undo puts the old plan back', () => {
  const { core } = setup('');
  const before = core.getWorkoutPlan();
  ok(core, T());
  core.acceptPendingPlan();
  const x = core.getWorkoutPlan().days[0].exercises[0];
  assertEqual([x.name, x.type, x.sets, x.seconds, x.reps, x.weight], ['Plank', 'timed', 3, 45, undefined, undefined]);
  assertEqual(core.getExerciseLibrary().find((l) => l.id === x.id).type, 'timed');
  core.undoPlanReplacement();
  assertEqual(core.getWorkoutPlan(), before);
});

test('Claude plan: the schema allows type and seconds as optional fields, and the prompts explain the types', async () => {
  const { core, assistant } = setup(day([T(), W]));
  const r = await core.proposePlan({});
  assertEqual(r.status, 'ok');
  assertEqual(r.proposal.days[0].exercises[0].type, 'timed');
  const props = assistant.calls[0].schema.properties.days.items.properties.exercises.items;
  assertEqual(props.properties.type.enum, ['weighted', 'bodyweight', 'timed']);
  assertTrue(!!props.properties.seconds);
  assertEqual(props.required, ['name', 'sets'], 'type, reps, weight and seconds are optional');
  const sys = assistant.calls[0].system;
  assertTrue(/timed/i.test(sys) && /bodyweight/i.test(sys) && /seconds/.test(sys), 'system prompt explains the types');
});

test('Claude plan: recent results name each type and show the Best Set in its unit', () => {
  const { storage, core } = setup('');
  storage.write('sessions', [{ id: 's', status: 'finished', startedAt: 1, finishedAt: 2, dayId: 'd', dayName: 'Mixed', exercises: [
    { exerciseId: 'a', name: 'Bench Press', target: { sets: 3, reps: 8, weight: 100 }, sets: [{ weight: 135, reps: 8 }] },
    { exerciseId: 'b', name: 'Push-Up', type: 'bodyweight', target: { sets: 3, reps: 12 }, sets: [{ reps: 15 }, { reps: 20 }] },
    { exerciseId: 'c', name: 'Plank', type: 'timed', target: { sets: 3, seconds: 30 }, sets: [{ seconds: 45 }, { seconds: 40 }] }] }]);
  const text = core.getPlanRequestPreview({}).text;
  assertTrue(text.indexOf('Bench Press: best 135 lb x 8') >= 0, text);
  assertTrue(text.indexOf('Push-Up (bodyweight): best 20 reps') >= 0, text);
  assertTrue(text.indexOf('Plank (timed): best 45 sec') >= 0, text);
});

test('Copy my context: explains the types, the example shows them, and the current plan lists typed Targets', () => {
  const { core } = setup('');
  core.addExercise('day-push', 'Plank', { type: 'timed', sets: 3, seconds: 45 });
  const text = core.copyMyContext({}).text;
  assertTrue(/"type"/.test(text) && /"seconds"/.test(text), 'schema in the text');
  assertTrue(/HOW TO ANSWER[\s\S]*timed/i.test(text), 'HOW TO ANSWER explains types');
  assertTrue(/Plank 3x45 sec \(timed\)/.test(text), 'current plan line');
  assertTrue(/Bench Press 3x8 @ 135 lb/.test(text), 'weighted line unchanged');
  const ex = JSON.parse(text.slice(text.indexOf('Example reply:\n') + 15).split('\n')[0]);
  assertTrue(ex.days[0].exercises.some((x) => x.type === 'timed') && ex.days[0].exercises.some((x) => x.type === 'bodyweight'), 'example has both');
  assertEqual(core.pastePlan(JSON.stringify(ex)).status, 'ok', 'the example is itself valid');
});

const AD = (exercises) => ({ exercises });
test('Adjust: typed replies are validated the same way and the diff shows type changes', async () => {
  let { core } = setup(AD([W, T({ reps: 4 })]));
  let r = await core.proposeAdjustment({ dayId: 'day-push' });
  assertEqual([r.status, r.kind], ['error', 'invalid']);
  ({ core } = setup(AD([W, T()])));
  r = await core.proposeAdjustment({ dayId: 'day-push' });
  assertEqual(r.status, 'ok');
  assertEqual(r.proposal.exercises[1].type, 'timed');
  assertEqual(r.changes.added, [{ name: 'Plank' }]);
  ({ core } = setup(AD([{ name: 'Bench Press', type: 'timed', sets: 3, seconds: 30 }])));
  r = await core.proposeAdjustment({ dayId: 'day-push' });
  // Bench Press already exists as Weighted, so Claude's type is ignored and the Target is rebuilt for Weighted.
  assertEqual(r.changes.changed, [{ name: 'Bench Press', from: { sets: 3, reps: 8, weight: 135 }, to: { sets: 3, reps: 10, weight: 0 } }]);
});

test('Adjust: the request text shows typed Targets, and the schema and prompt explain types', async () => {
  const { core, assistant } = setup(AD([W]));
  core.addExercise('day-push', 'Plank', { type: 'timed', sets: 3, seconds: 45 });
  core.addExercise('day-push', 'Push-Up', { type: 'bodyweight', sets: 3, reps: 12 });
  const preview = core.getAdjustRequestPreview({ dayId: 'day-push' }).text;
  assertTrue(/Plank 3x45 sec \(timed\)/.test(preview) && /Push-Up 3x12 \(bodyweight\)/.test(preview) && /Bench Press 3x8 @ 135 lb/.test(preview), preview);
  await core.proposeAdjustment({ dayId: 'day-push' });
  const req = assistant.calls[0];
  assertEqual(req.schema.properties.exercises.items.properties.type.enum, ['weighted', 'bodyweight', 'timed']);
  assertEqual(req.schema.properties.exercises.items.required, ['name', 'sets']);
  assertTrue(/timed/i.test(req.system) && /bodyweight/i.test(req.system));
  assertEqual(req.user, preview, 'what is sent is what was shown');
});

test('Adjust: today only holds typed Exercises for the next Session; permanent writes them to the plan and the day history', async () => {
  let { core } = setup(AD([W, T()]));
  await core.proposeAdjustment({ dayId: 'day-push' });
  core.applyAdjustment({ mode: 'today' });
  assertEqual(core.getTodayVersion('day-push').exercises[1].type, 'timed');
  const s = core.startSession('day-push');
  assertEqual([s.exercises[1].type, s.exercises[1].target], ['timed', { sets: 3, seconds: 45 }]);
  core.discardSession();
  ({ core } = setup(AD([W, T()])));
  await core.proposeAdjustment({ dayId: 'day-push' });
  core.applyAdjustment({ mode: 'permanent' });
  assertEqual(core.getWorkoutPlan().days[0].exercises[1].seconds, 45);
  assertEqual(core.getWorkoutDayHistory('day-push')[0].applied.exercises[1].type, 'timed');
  assertEqual(core.undoLastAdjustment('day-push'), { ok: true });
  assertEqual(core.getWorkoutPlan().days[0].exercises.length, 4);
});

test('Adjust during a Session: typed Exercises join the Session; an Exercise with logged Sets keeps its own type', async () => {
  const { core } = setup(AD([{ name: 'Bench Press', type: 'timed', sets: 3, seconds: 30 }, T()]));
  core.startSession('day-push');
  core.logSet('ex-bench-press', 135, 8);
  await core.proposeAdjustment({ dayId: 'day-push' });
  core.applyAdjustment({ mode: 'today' });
  const s = core.getActiveSession();
  const bench = s.exercises.find((e) => e.exerciseId === 'ex-bench-press');
  assertEqual([bench.type, bench.target, bench.sets], [undefined, { sets: 3, reps: 10, weight: 0 }, [{ weight: 135, reps: 8 }]]);
  assertEqual(s.exercises.find((e) => e.name === 'Plank').target, { sets: 3, seconds: 45 });
});
})();
