/* Exercise types (Weighted, Bodyweight, Timed) through the core's public operations: in-memory storage, no network. */
(function () {
const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const PUSH = 'day-push';
const planEx = (core, id) => core.getWorkoutPlan().days.reduce((f, d) => f || d.exercises.find((x) => x.id === id), null);
const threw = (fn) => { try { fn(); return false; } catch (e) { return true; } };

test('plan: a Timed Exercise has sets and seconds only; a Bodyweight one has sets and reps only; Weighted is unchanged', () => {
  const core = mk();
  const t = core.addExercise(PUSH, 'Plank', { type: 'timed', sets: 3, seconds: 45 });
  assertEqual([t.type, t.sets, t.seconds, t.reps, t.weight], ['timed', 3, 45, undefined, undefined]);
  const b = core.addExercise(PUSH, 'Ring Row', { type: 'bodyweight', sets: 3, reps: 12 });
  assertEqual([b.type, b.sets, b.reps, b.weight, b.seconds], ['bodyweight', 3, 12, undefined, undefined]);
  const w = core.addExercise(PUSH, 'Cable Fly', { sets: 3, reps: 12, weight: 25 });
  assertEqual([w.type, w.sets, w.reps, w.weight], [undefined, 3, 12, 25]);
  assertEqual(planEx(core, t.id).seconds, 45, 'saved in the plan');
});
test('plan: seconds are a whole number from 1 to 600, and forbidden fields are rejected', () => {
  const core = mk();
  assertTrue(threw(() => core.addExercise(PUSH, 'Plank', { type: 'timed', seconds: 0 })), '0 sec');
  assertTrue(threw(() => core.addExercise(PUSH, 'Plank', { type: 'timed', seconds: 601 })), '601 sec');
  assertTrue(threw(() => core.addExercise(PUSH, 'Plank', { type: 'timed', seconds: 7.5 })), 'fraction');
  assertTrue(threw(() => core.addExercise(PUSH, 'Plank', { type: 'timed', reps: 5 })), 'timed has no reps');
  assertTrue(threw(() => core.addExercise(PUSH, 'Plank', { type: 'timed', weight: 5 })), 'timed has no weight');
  assertTrue(threw(() => core.addExercise(PUSH, 'Ring Row', { type: 'bodyweight', weight: 5 })), 'bodyweight has no weight');
  assertTrue(threw(() => core.addExercise(PUSH, 'Cable Fly', { type: 'bodyweight', seconds: 5 })), 'only timed has seconds');
  assertTrue(threw(() => core.addExercise(PUSH, 'Cable Fly', { type: 'wobbly' })), 'unknown type');
  assertEqual(core.getWorkoutPlan().days[0].exercises.length, 4, 'nothing was added');
  assertEqual(core.addExercise(PUSH, 'Plank', { type: 'timed' }).seconds, 30, 'a new Timed Target defaults to 30 sec');
  assertEqual(core.addExercise(PUSH, 'Ring Row', { type: 'bodyweight' }).reps, 10);
});

test('plan: a name picks a default type only when first created by hand, and never overrides an explicit type', () => {
  const core = mk();
  const add = (n, t) => core.addExercise(PUSH, n, t);
  assertEqual(add('Plank').type, 'timed');
  assertEqual(add('  side   PLANK ').type, 'timed');
  assertEqual(add('Wall Sit').type, 'timed');
  assertEqual(add('Dead Hang').type, 'timed');
  assertEqual(add('Push-Up').type, 'bodyweight');
  assertEqual(add('Pull-ups').type, 'bodyweight');
  assertEqual(add('Chin Up').type, 'bodyweight');
  assertEqual(add('Burpees').type, 'bodyweight');
  assertEqual(add('Bench Dip').type, 'bodyweight');
  assertEqual(add('Weighted Dip').type, undefined, 'a loaded name stays Weighted');
  assertEqual(add('Cable Crunch').type, undefined, 'a loaded name stays Weighted');
  assertEqual(add('Farmer\'s Carry').type, undefined);
  assertEqual(add('Weighted Plank').type, undefined);
  assertEqual(add('Plankton Curl').type, undefined, 'whole words only');
  assertEqual(add('Squat Jump').type, undefined);
  assertEqual(add('Dumbbell Curl', { type: 'bodyweight' }).type, 'bodyweight', 'explicit wins');
  const p = core.addExercise('day-pull', 'Plank Row', {});
  assertEqual(p.type, undefined);
  const q = core.addExercise('day-pull', 'Push Up', { type: 'weighted', weight: 10 });
  assertEqual([q.type, q.weight], [undefined, 10], 'explicit Weighted beats the name default');
  // an Exercise already in the library keeps its library type, whatever its name suggests
  core.updateTarget(PUSH, core.getWorkoutPlan().days[0].exercises.find((x) => x.name === 'Plank').id, { type: 'weighted', weight: 20 });
  core.removeExercise(PUSH, core.getWorkoutPlan().days[0].exercises.find((x) => x.name === 'Plank').id);
  assertEqual(core.addExercise('day-pull', 'plank').type, undefined, 'library type wins over the name default');
  assertEqual(core.getExerciseLibrary().find((l) => l.name === 'Push-Up').type, 'bodyweight', 'library carries the type');
});

test('plan: changing the type converts the Target, follows the Exercise in every Workout Day, and old Sessions keep their snapshot', () => {
  const core = mk();
  const bench = 'ex-bench-press';
  core.addExercise('day-pull', 'Bench Press');
  core.startSession(PUSH);
  core.logSet(bench, 135, 8);
  core.finishSession();
  core.updateTarget(PUSH, bench, { type: 'timed' });
  const x = planEx(core, bench);
  assertEqual([x.type, x.sets, x.seconds, x.reps, x.weight], ['timed', 3, 30, undefined, undefined]);
  const other = core.getWorkoutPlan().days.find((d) => d.id === 'day-pull').exercises.find((e) => e.id === bench);
  assertEqual([other.type, other.seconds, other.reps], ['timed', 30, undefined], 'same Exercise in another day follows');
  assertEqual(core.getExerciseLibrary().find((l) => l.id === bench).type, 'timed');
  core.updateTarget(PUSH, bench, { type: 'weighted', reps: 6, weight: 140 });
  assertEqual(planEx(core, bench), { id: bench, name: 'Bench Press', sets: 3, reps: 6, weight: 140 }, 'back to Weighted: no type field');
  assertEqual(core.getSessionSummary(core.listFinishedSessions()[0].sessionId).exercises[0].bestSet, { weight: 135, reps: 8 });
});

test('plan: swapping an Exercise takes the type of the new one', () => {
  const core = mk();
  core.swapExercise(PUSH, 'ex-bench-press', 'Plank');
  const x = core.getWorkoutPlan().days[0].exercises[0];
  assertEqual([x.name, x.type, x.sets, x.seconds, x.weight], ['Plank', 'timed', 3, 30, undefined]);
});
// A plan with one Exercise of each type on the Push day.
function typedCore(storage) {
  const core = mk(storage);
  core.addExercise(PUSH, 'Plank', { type: 'timed', sets: 3, seconds: 45 });
  core.addExercise(PUSH, 'Push-Up', { sets: 3, reps: 15 });
  return core;
}
const PLANK = 'ex-plank-id', PUSHUP = 'ex-pushup-id';
function ids(core) { const xs = core.getWorkoutPlan().days[0].exercises; return { plank: xs.find((x) => x.name === 'Plank').id, pushup: xs.find((x) => x.name === 'Push-Up').id }; }
const snap = (s, id) => s.exercises.find((e) => e.exerciseId === id);

test('Session: snapshots carry the type and the type-shaped Target', () => {
  const core = typedCore();
  const { plank, pushup } = ids(core);
  const s = core.startSession(PUSH);
  assertEqual(snap(s, plank).type, 'timed');
  assertEqual(snap(s, plank).target, { sets: 3, seconds: 45 });
  assertEqual(snap(s, pushup).type, 'bodyweight');
  assertEqual(snap(s, pushup).target, { sets: 3, reps: 15 });
  assertEqual(snap(s, 'ex-bench-press').type, undefined);
  assertEqual(snap(s, 'ex-bench-press').target, { sets: 3, reps: 8, weight: 135 });
});

test('Session: logging and undoing Sets works per type with validation', () => {
  const core = typedCore();
  const { plank, pushup } = ids(core);
  core.startSession(PUSH);
  let s = core.logSet(plank, { seconds: 40 });
  s = core.logSet(plank, { seconds: 35 });
  assertEqual(snap(s, plank).sets, [{ seconds: 40 }, { seconds: 35 }]);
  s = core.logSet(pushup, { reps: 12 });
  assertEqual(snap(s, pushup).sets, [{ reps: 12 }]);
  s = core.logSet('ex-bench-press', 135, 8);
  assertEqual(snap(s, 'ex-bench-press').sets, [{ weight: 135, reps: 8 }]);
  s = core.logSet('ex-bench-press', { weight: 140, reps: 6 });
  assertEqual(snap(s, 'ex-bench-press').sets[1], { weight: 140, reps: 6 });
  s = core.undoLastSet(plank);
  assertEqual(snap(s, plank).sets, [{ seconds: 40 }]);
  assertTrue(threw(() => core.logSet(plank, { seconds: 0 })), '0 sec');
  assertTrue(threw(() => core.logSet(plank, { seconds: 601 })), '601 sec');
  assertTrue(threw(() => core.logSet(plank, { seconds: 30.5 })), 'fraction');
  assertTrue(threw(() => core.logSet(plank, { reps: 5 })), 'timed takes seconds');
  assertTrue(threw(() => core.logSet(pushup, { reps: 0 })), '0 reps');
  assertTrue(threw(() => core.logSet(pushup, { weight: 10, reps: 5 })), 'bodyweight has no weight');
  assertTrue(threw(() => core.logSet('ex-bench-press', { reps: 5 })), 'weighted needs weight');
  assertTrue(threw(() => core.logSet('ex-bench-press', -5, 5)), 'negative weight');
  assertEqual(snap(core.getActiveSession(), pushup).sets.length, 1, 'bad Sets were not saved');
});

test('Session: steppers pre-fill from the last Set, then Last time, then the Target, in the right unit', () => {
  const st = GymLog.createMemoryStorage();
  const core = typedCore(st);
  const { plank, pushup } = ids(core);
  let s = core.startSession(PUSH);
  assertEqual(snap(s, plank).prefill, { seconds: 45 });
  assertEqual(snap(s, pushup).prefill, { reps: 15 });
  assertEqual(snap(s, 'ex-bench-press').prefill, { weight: 135, reps: 8 });
  core.logSet(plank, { seconds: 50 }); core.logSet(pushup, { reps: 11 });
  s = core.getActiveSession();
  assertEqual([snap(s, plank).prefill, snap(s, pushup).prefill], [{ seconds: 50 }, { reps: 11 }]);
  core.finishSession();
  s = core.startSession(PUSH);
  assertEqual([snap(s, plank).prefill, snap(s, pushup).prefill], [{ seconds: 50 }, { reps: 11 }], 'Last time');
  assertEqual(snap(s, plank).lastTime, [{ seconds: 50 }]);
});

test('Session: Last time ignores earlier Sessions of a different type for the same Exercise', () => {
  const core = mk();
  core.startSession(PUSH);
  core.logSet('ex-bench-press', 135, 8);
  core.finishSession();
  core.updateTarget(PUSH, 'ex-bench-press', { type: 'bodyweight', reps: 10 });
  const s = core.startSession(PUSH);
  assertEqual(snap(s, 'ex-bench-press').lastTime, []);
  assertEqual(snap(s, 'ex-bench-press').prefill, { reps: 10 });
});
// Finished Session seeded straight into storage: exercises = [[id, name, type, sets]]
function seed(st, id, finishedAt, exercises, dayId) {
  const list = st.read('sessions') || [];
  list.push({ id, status: 'finished', startedAt: finishedAt - 1000, finishedAt, dayId: dayId || PUSH, dayName: 'Push',
    exercises: exercises.map(([exerciseId, name, type, sets]) => Object.assign({ exerciseId, name, target: { sets: 3, reps: 8, weight: 100 }, sets }, type ? { type } : {})) });
  st.write('sessions', list);
}
const entry = (sum, id) => sum.exercises.find((x) => x.exerciseId === id);

test('Best Set per type: Weighted heaviest then reps, Bodyweight most reps, Timed longest; shown in the right shape', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 's1', 10, [
    ['ex-bench-press', 'Bench Press', null, [{ weight: 135, reps: 8 }, { weight: 145, reps: 5 }, { weight: 145, reps: 6 }]],
    ['p', 'Push-Up', 'bodyweight', [{ reps: 12 }, { reps: 20 }, { reps: 15 }]],
    ['pl', 'Plank', 'timed', [{ seconds: 40 }, { seconds: 65 }, { seconds: 50 }]],
  ]);
  const sum = mk(st).getSessionSummary('s1');
  assertEqual(entry(sum, 'ex-bench-press').bestSet, { weight: 145, reps: 6 });
  assertEqual(entry(sum, 'p').bestSet, { reps: 20 });
  assertEqual(entry(sum, 'pl').bestSet, { seconds: 65 });
  assertEqual([entry(sum, 'ex-bench-press').type, entry(sum, 'p').type, entry(sum, 'pl').type], [undefined, 'bodyweight', 'timed']);
});

test('Best Set change since Last time reads in the unit of the type, and is new when there is no same-type Last time', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'a', 10, [['p', 'Push-Up', 'bodyweight', [{ reps: 15 }]], ['pl', 'Plank', 'timed', [{ seconds: 40 }]], ['t', 'Thing', 'timed', [{ seconds: 40 }]]]);
  seed(st, 'b', 20, [['p', 'Push-Up', 'bodyweight', [{ reps: 17 }]], ['pl', 'Plank', 'timed', [{ seconds: 35 }]], ['t', 'Thing', 'bodyweight', [{ reps: 9 }]]]);
  const sum = mk(st).getSessionSummary('b');
  assertEqual(entry(sum, 'p').change, { kind: 'up', unit: 'reps', amount: 2 });
  assertEqual(entry(sum, 'pl').change, { kind: 'down', unit: 'sec', amount: 5 });
  assertEqual(entry(sum, 't').change, { kind: 'new' }, 'type changed: starts fresh');
  seed(st, 'c', 30, [['pl', 'Plank', 'timed', [{ seconds: 35 }]]]);
  assertEqual(entry(mk(st).getSessionSummary('c'), 'pl').change, { kind: 'same' });
});

test('Personal Record per type: strictly beats earlier same-type Best Sets; a type change starts fresh', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'a', 10, [['p', 'Push-Up', 'bodyweight', [{ reps: 15 }]], ['pl', 'Plank', 'timed', [{ seconds: 40 }]], ['t', 'Thing', 'weighted', [{ weight: 500, reps: 1 }]]]);
  seed(st, 'b', 20, [['p', 'Push-Up', 'bodyweight', [{ reps: 15 }, { reps: 18 }]], ['pl', 'Plank', 'timed', [{ seconds: 45 }, { seconds: 50 }]], ['t', 'Thing', 'timed', [{ seconds: 20 }]]]);
  const sum = mk(st).getSessionSummary('b');
  assertEqual(sum.personalRecords.map((r) => [r.name, r.type, r.reps, r.seconds, r.weight, r.previousBest]), [['Push-Up', 'bodyweight', 18, undefined, undefined, 15], ['Plank', 'timed', undefined, 50, undefined, 40]]);
  assertEqual(sum.recordSets.p, [false, true]);
  assertEqual(sum.recordSets.pl, [true, true], 'each Set that beats the old best and any earlier Set is marked');
  assertEqual(sum.recordSets.t, [false], 'no earlier timed Session of Thing: no record');
  seed(st, 'c', 30, [['p', 'Push-Up', 'bodyweight', [{ reps: 18 }]]]);
  assertEqual(mk(st).getSessionSummary('c').personalRecords, [], 'equal is not a record');
});

test('Today recap lists records in the right unit', () => {
  const st = GymLog.createMemoryStorage();
  const day = new Date(2026, 2, 10, 12).getTime();
  seed(st, 'a', day - 86400000, [['pl', 'Plank', 'timed', [{ seconds: 40 }]]]);
  seed(st, 'b', day, [['pl', 'Plank', 'timed', [{ seconds: 55 }]]]);
  const r = mk(st).getTodayRecap({ now: day + 1000 });
  assertEqual(r.personalRecords, [{ name: 'Plank', type: 'timed', seconds: 55 }]);
});

test('History: Best Set per Session, only Sessions of the current (most recent) type', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'a', 10, [['t', 'Thing', null, [{ weight: 100, reps: 5 }]]]);
  seed(st, 'b', 20, [['t', 'Thing', 'timed', [{ seconds: 30 }, { seconds: 45 }]]]);
  seed(st, 'c', 30, [['t', 'Thing', 'timed', [{ seconds: 50 }]]]);
  const h = mk(st).getExerciseHistory('t');
  assertEqual(h.map((x) => [x.sessionId, x.type, x.seconds, x.weight]), [['b', 'timed', 45, undefined], ['c', 'timed', 50, undefined]]);
  const st2 = GymLog.createMemoryStorage();
  seed(st2, 'a', 10, [['t', 'Thing', null, [{ weight: 100, reps: 5 }]]]);
  assertEqual(mk(st2).getExerciseHistory('t'), [{ sessionId: 'a', finishedAt: 10, weight: 100, reps: 5 }]);
});
test('Session changes: add, swap and switch day carry types and type-shaped Targets', () => {
  const core = typedCore();
  const { plank, pushup } = ids(core);
  core.startSession('day-pull');
  core.addSessionExercise({ exerciseId: plank });
  core.addSessionExercise({ name: 'Burpees' }); // typed by hand: default by name
  core.addSessionExercise({ name: 'Cable Crunch' });
  let s = core.getActiveSession();
  assertEqual(snap(s, plank).type, 'timed');
  assertEqual(snap(s, plank).target, { sets: 3, seconds: 45 });
  const burp = s.exercises.find((e) => e.name === 'Burpees');
  assertEqual([burp.type, burp.target], ['bodyweight', { sets: 3, reps: 10 }]);
  assertEqual(s.exercises.find((e) => e.name === 'Cable Crunch').type, undefined);
  assertEqual(core.getExerciseLibrary().find((l) => l.name === 'Burpees').type, 'bodyweight', 'new library entry remembers the type');
  core.swapSessionExercise('ex-barbell-row', { name: 'Wall Sit' });
  s = core.getActiveSession();
  const wall = s.exercises.find((e) => e.name === 'Wall Sit');
  assertEqual([wall.type, wall.target], ['timed', { sets: 3, seconds: 30 }], 'swap keeps the sets, takes the new type');
  core.swapSessionExercise(plank, { exerciseId: 'ex-leg-press' });
  assertEqual(snap(core.getActiveSession(), 'ex-leg-press').target, { sets: 3, reps: 10, weight: 0 }, 'back to weighted: defaults for the new fields');
  core.switchSessionDay(PUSH);
  s = core.getActiveSession();
  assertEqual([snap(s, plank).type, snap(s, plank).target, snap(s, pushup).type], ['timed', { sets: 3, seconds: 45 }, 'bodyweight']);
  assertEqual(core.getWorkoutPlan().days[1].exercises.length, 4, 'the plan is untouched');
});
test('Backup: typed plan, library and Sessions round-trip with the version still 1', () => {
  const st = GymLog.createMemoryStorage();
  const core = typedCore(st);
  const { plank, pushup } = ids(core);
  core.startSession(PUSH);
  core.logSet(plank, { seconds: 40 }); core.logSet(pushup, { reps: 12 }); core.logSet('ex-bench-press', 135, 8);
  core.finishSession();
  const file = core.exportBackup();
  assertEqual(file.version, 1);
  const fresh = mk();
  assertEqual(fresh.importBackup(JSON.stringify(file)), { ok: true });
  assertEqual(fresh.exportBackup(), file);
  assertEqual(fresh.getWorkoutPlan().days[0].exercises.find((x) => x.id === plank).seconds, 45);
  assertEqual(fresh.getExerciseLibrary().find((l) => l.id === plank).type, 'timed');
  assertEqual(fresh.listFinishedSessions()[0].exercises.map((e) => e.bestSet), [{ weight: 135, reps: 8 }, { seconds: 40 }, { reps: 12 }]);
});

test('Backup: bad types, seconds and forbidden fields are rejected and nothing changes', () => {
  const core = typedCore();
  core.startSession(PUSH);
  const { plank } = ids(core);
  core.logSet(plank, { seconds: 40 });
  core.finishSession();
  const good = core.exportBackup();
  const target = mk();
  const before = JSON.stringify(target.exportBackup());
  const edit = (fn) => { const f = JSON.parse(JSON.stringify(good)); fn(f.data); return f; };
  const planEx = (d) => d.workoutPlan.days[0].exercises.find((x) => x.name === 'Plank');
  const snapOf = (d) => d.sessions[0].exercises.find((x) => x.name === 'Plank');
  const bad = {
    'unknown plan type': (d) => { planEx(d).type = 'cardio'; },
    'timed plan Exercise with 0 seconds': (d) => { planEx(d).seconds = 0; },
    'timed plan Exercise over 600 seconds': (d) => { planEx(d).seconds = 601; },
    'timed plan Exercise with reps': (d) => { planEx(d).reps = 5; },
    'timed plan Exercise without seconds': (d) => { delete planEx(d).seconds; },
    'bodyweight plan Exercise with weight': (d) => { d.workoutPlan.days[0].exercises.find((x) => x.name === 'Push-Up').weight = 10; },
    'unknown library type': (d) => { d.exerciseLibrary[0].type = 'cardio'; },
    'unknown snapshot type': (d) => { snapOf(d).type = 'cardio'; },
    'snapshot target with bad seconds': (d) => { snapOf(d).target.seconds = 0; },
    'timed Set with reps': (d) => { snapOf(d).sets[0].reps = 3; },
    'timed Set with bad seconds': (d) => { snapOf(d).sets[0].seconds = 601; },
    'weighted Set with seconds': (d) => { d.sessions[0].exercises[0].sets.push({ weight: 1, reps: 1, seconds: 3 }); },
  };
  Object.keys(bad).forEach((k) => {
    const r = target.importBackup(edit(bad[k]));
    assertEqual([k, r.ok], [k, false]);
    assertEqual(JSON.stringify(target.exportBackup()), before, k + ' changed something');
  });
});

test('Old data: a plan, library and Sessions saved before types behave as Weighted everywhere', () => {
  const st = GymLog.createMemoryStorage();
  st.write('workoutPlan', { days: [{ id: 'day-a', name: 'A', exercises: [{ id: 'ex-1', name: 'Squat', sets: 3, reps: 5, weight: 200 }] }] });
  st.write('exerciseLibrary', [{ id: 'ex-1', name: 'Squat' }]);
  st.write('sessions', [{ id: 's1', status: 'finished', startedAt: 1, finishedAt: 10, dayId: 'day-a', dayName: 'A',
    exercises: [{ exerciseId: 'ex-1', name: 'Squat', target: { sets: 3, reps: 5, weight: 190 }, sets: [{ weight: 190, reps: 5 }] }] }]);
  const core = mk(st);
  assertEqual(core.getExerciseLibrary(), [{ id: 'ex-1', name: 'Squat' }]);
  const s = core.startSession('day-a');
  assertEqual(s.exercises[0].target, { sets: 3, reps: 5, weight: 200 });
  assertEqual(s.exercises[0].lastTime, [{ weight: 190, reps: 5 }]);
  assertEqual(s.exercises[0].prefill, { weight: 190, reps: 5 });
  core.logSet('ex-1', 205, 5);
  const sum = core.finishSession();
  assertEqual(sum.exercises[0].bestSet, { weight: 205, reps: 5 });
  assertEqual(sum.exercises[0].change, { kind: 'up', unit: 'lb', amount: 15 });
  assertEqual(sum.personalRecords.map((r) => [r.weight, r.reps, r.previousBest]), [[205, 5, 190]]);
  assertEqual(core.getExerciseHistory('ex-1').map((h) => [h.weight, h.reps]), [[190, 5], [205, 5]]);
  assertEqual(core.getTodayRecap({ now: Date.now() }).personalRecords, [{ name: 'Squat', weight: 205, reps: 5 }]);
  const text = core.getPlanRequestPreview({}).text;
  assertTrue(text.indexOf('Squat: best 205 lb x 5') >= 0, text);
  assertEqual(mk().importBackup(JSON.stringify(core.exportBackup())), { ok: true });
});

test('Old backups with no types still import', () => {
  const core = mk();
  const plain = { version: 1, data: { profile: null, claudeModel: null,
    workoutPlan: { days: [{ id: 'd', name: 'D', exercises: [{ id: 'e', name: 'E', sets: 3, reps: 8, weight: 100 }] }] },
    exerciseLibrary: [{ id: 'e', name: 'E' }],
    sessions: [{ id: 's', status: 'finished', startedAt: 1, finishedAt: 2, dayId: 'd', dayName: 'D', exercises: [{ exerciseId: 'e', name: 'E', target: { sets: 3, reps: 8, weight: 100 }, sets: [{ weight: 100, reps: 8 }] }] }] } };
  assertEqual(core.importBackup(plain), { ok: true });
  assertEqual(core.getWorkoutPlan().days[0].exercises[0].weight, 100);
});

test('display: a Weighted Target with no weight reads as bodyweight, not "at 0 lb"', () => {
  const f = GymLog.exerciseTypes.formatTarget;
  assertEqual(f({ sets: 3, reps: 10, weight: 0 }), '3 x 10 bodyweight');
  assertEqual(f({ sets: 3, reps: 8, weight: 135 }), '3 x 8 at 135 lb');
  assertEqual(f({ type: 'timed', sets: 3, seconds: 30 }), '3 x 30 sec');
});
})();
