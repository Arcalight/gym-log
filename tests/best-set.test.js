/* Best Set, Last time and change tests: core public operations, in-memory storage. */
(function () {
const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const BENCH = 'ex-bench-press', OHP = 'ex-overhead-press';
function seed(storage, id, dayId, finishedAt, exercises) {
  const list = storage.read('sessions') || [];
  list.push({ id, status: 'finished', startedAt: finishedAt - 1000, finishedAt, dayId, dayName: dayId === 'day-push' ? 'Push' : 'Pull',
    exercises: exercises.map(([exerciseId, sets]) => ({ exerciseId, name: exerciseId === BENCH ? 'Bench Press' : exerciseId, target: { sets: 3, reps: 8, weight: 100 }, sets: sets.map(([weight, reps]) => ({ weight, reps })) })) });
  storage.write('sessions', list);
}
const bestOf = (sum, id) => sum.exercises.find((x) => x.exerciseId === id);

test('Best Set: heaviest weight, more reps breaks a tie; skipped and empty Exercises have none', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 's1', 'day-push', 10, [[BENCH, [[135, 8], [145, 5], [145, 6], [140, 12]]], [OHP, []]]);
  const sum = mk(st).getSessionSummary('s1');
  assertEqual(bestOf(sum, BENCH).bestSet, { weight: 145, reps: 6 });
  assertEqual(bestOf(sum, OHP), undefined, 'no Sets means no Best Set entry');
});

test('Best Set change since Last time: up, down, same by weight, then reps; new when no Last time', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'p1', 'day-push', 10, [[BENCH, [[135, 8]]], [OHP, [[60, 8]]]]);
  const core = mk(st);
  core.startSession('day-push');
  core.logSet(BENCH, 140, 8);
  core.logSet(OHP, 60, 10);
  core.logSet('ex-triceps-pushdown', 40, 12);
  const sum = core.finishSession();
  assertEqual(bestOf(sum, BENCH).change, { kind: 'up', unit: 'lb', amount: 5 });
  assertEqual(bestOf(sum, OHP).change, { kind: 'up', unit: 'reps', amount: 2 });
  assertEqual(bestOf(sum, 'ex-triceps-pushdown').change, { kind: 'new' });
  core.startSession('day-push');
  core.logSet(BENCH, 135, 8);
  core.logSet(OHP, 60, 10);
  const s2 = core.finishSession();
  assertEqual(bestOf(s2, BENCH).change, { kind: 'down', unit: 'lb', amount: 5 });
  assertEqual(bestOf(s2, OHP).change, { kind: 'same' });
});

test('Last time is the latest earlier finished Session with the Exercise, on any Workout Day, and ignores the active Session', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'p1', 'day-push', 10, [[BENCH, [[100, 8]]]]);
  seed(st, 'p2', 'day-pull', 20, [[BENCH, [[120, 8]]]]); // different day, latest
  seed(st, 'p3', 'day-push', 30, [[OHP, [[50, 8]]]]); // later Session without Bench: skipped over
  const core = mk(st);
  core.startSession('day-push');
  core.logSet(BENCH, 125, 8);
  assertEqual(bestOf(core.getSessionSummary(core.getActiveSession().id), BENCH).change, { kind: 'up', unit: 'lb', amount: 5 }, 'live Summary too');
  const sum = core.finishSession();
  assertEqual(bestOf(sum, BENCH).change, { kind: 'up', unit: 'lb', amount: 5 });
  assertEqual(bestOf(mk(st).getSessionSummary('p1'), BENCH).change, { kind: 'new' }, 'older Session sees only what was before it');
});

test('Session Summary has duration, total Sets, Personal Records and no Volume', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'p1', 'day-push', 10, [[BENCH, [[100, 8]]]]);
  const core = mk(st);
  core.startSession('day-push');
  core.logSet(BENCH, 110, 8); core.logSet(BENCH, 110, 7);
  const sum = core.finishSession();
  assertEqual(sum.totalSets, 2);
  assertTrue(typeof sum.durationMs === 'number');
  assertEqual(sum.personalRecords.map((p) => [p.name, p.weight, p.reps, p.previousBest]), [['Bench Press', 110, 8, 100]]);
  const keys = Object.keys(sum).join(',').toLowerCase();
  assertTrue(keys.indexOf('volume') < 0 && sum.comparison === undefined, keys);
});

test('Today recap shows Sets, duration and Personal Records, no Volume', () => {
  const st = GymLog.createMemoryStorage();
  const day = new Date(2026, 2, 10, 12).getTime();
  seed(st, 's1', 'day-push', day - 86400000 * 7, [[BENCH, [[100, 8]]]]);
  seed(st, 's2', 'day-push', day, [[BENCH, [[110, 6], [105, 8]]]]);
  const r = mk(st).getTodayRecap({ now: day + 3600000 });
  assertEqual([r.totalSets, r.durationMs], [2, 1000]);
  assertEqual(r.personalRecords, [{ name: 'Bench Press', weight: 110, reps: 6 }]);
  assertEqual(r.volume, undefined);
});

test('Exercise history is Best Set per Session, and listing Sessions has no Volume', () => {
  const st = GymLog.createMemoryStorage();
  seed(st, 'a', 'day-push', 10, [[BENCH, [[135, 8], [145, 5], [145, 6]]]]);
  const list = mk(st).listFinishedSessions();
  assertEqual(list[0].volume, undefined);
  assertEqual(mk(st).getExerciseHistory(BENCH), [{ sessionId: 'a', finishedAt: 10, weight: 145, reps: 6 }]);
});
})();
