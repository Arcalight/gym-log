/* Finish / Session Summary / Personal Record / History tests: core public operations, in-memory storage. */
const fCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const BENCH = 'ex-bench-press', OHP = 'ex-overhead-press';
// Seed a finished Session in the stored shape (history before the code under test).
function seedFinished(storage, id, dayId, startedAt, finishedAt, exercises) {
  const list = storage.read('sessions') || [];
  list.push({ id, status: 'finished', startedAt, finishedAt, dayId, dayName: dayId === 'day-push' ? 'Push' : 'Pull',
    exercises: exercises.map(([exerciseId, sets]) => ({ exerciseId, name: exerciseId, target: { sets: 3, reps: 8, weight: 100 }, sets: sets.map(([weight, reps]) => ({ weight, reps })) })) });
  storage.write('sessions', list);
}

test('finishing locks the Session: no active Session, and Sets cannot be logged, undone or discarded', () => {
  const storage = GymLog.createMemoryStorage();
  const core = fCore(storage);
  const s = core.startSession('day-push');
  core.logSet(BENCH, 135, 8);
  const sum = core.finishSession();
  assertEqual(core.getActiveSession(), null);
  let threw = 0;
  try { core.logSet(BENCH, 135, 8); } catch (e) { threw++; }
  try { core.undoLastSet(BENCH); } catch (e) { threw++; }
  assertEqual(threw, 2);
  core.discardSession();
  const stored = storage.read('sessions');
  assertEqual(stored.length, 1, 'discard does not remove a finished Session');
  assertEqual(stored[0].status, 'finished');
  assertEqual(stored[0].sets, undefined);
  assertEqual(stored[0].exercises[0].sets, [{ weight: 135, reps: 8 }]);
  assertTrue(typeof stored[0].finishedAt === 'number');
  assertEqual(sum.sessionId, s.id);
  let none = false;
  try { core.finishSession(); } catch (e) { none = true; }
  assertTrue(none, 'finishing with no Session is refused');
  core.startSession('day-pull'); // a new Session can start after finishing
});

test('summary: duration, Exercises done (skipped excluded), Sets and Volume, with extra Sets', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 's1', 'day-push', 1000, 1000 + 45 * 60000, [[BENCH, [[100, 10], [100, 10], [100, 10], [100, 10]]], [OHP, [[50, 10]]]]);
  const sum = fCore(storage).getSessionSummary('s1');
  assertEqual(sum.durationMs, 45 * 60000);
  assertEqual(sum.exercisesDone, 2);
  assertEqual(sum.totalSets, 5);
  assertEqual(sum.volume, 4500);
  const core = fCore();
  core.startSession('day-push'); // 4 Exercises, only 2 touched
  core.logSet(BENCH, 135, 8); core.logSet(BENCH, 135, 8); core.logSet(BENCH, 140, 5);
  core.logSet('ex-triceps-pushdown', 40.5, 12);
  const s2 = core.finishSession();
  assertEqual(s2.exercisesDone, 2);
  assertEqual(s2.totalSets, 4);
  assertEqual(s2.volume, 135 * 8 * 2 + 700 + 486);
  assertTrue(s2.durationMs >= 0);
});

test('comparison is against the previous finished Session of the same Workout Day only', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'p1', 'day-push', 1, 2, [[BENCH, [[100, 10]]]]); // 1000
  seedFinished(storage, 'p2', 'day-push', 3, 4, [[BENCH, [[100, 10], [100, 10]]]]); // 2000 (previous)
  seedFinished(storage, 'l1', 'day-pull', 5, 6, [['ex-barbell-row', [[100, 50]]]]); // other day, ignored
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 100, 15); // 1500
  const sum = core.finishSession();
  assertEqual(sum.comparison, { previousSessionId: 'p2', previousVolume: 2000, difference: -500 });
  assertEqual(core.getSessionSummary('p2').comparison.previousVolume, 1000);
});

test('comparison handles no previous Session of that Workout Day', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'l1', 'day-pull', 1, 2, [['ex-barbell-row', [[100, 5]]]]);
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 100, 5);
  assertEqual(core.finishSession().comparison, null);
  assertEqual(core.getSessionSummary('l1').comparison, null);
});

test('Personal Record: heaviest weight beating all earlier finished Sessions, matched by exerciseId', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'p1', 'day-push', 1, 2, [[BENCH, [[150, 3]]]]);
  seedFinished(storage, 'p2', 'day-push', 3, 4, [[BENCH, [[140, 8]]]]);
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 150, 5); // ties best: not a record
  core.logSet(OHP, 200, 1); // no earlier OHP: nothing to beat
  const none = core.finishSession();
  assertEqual(none.personalRecords, []);
  core.startSession('day-push');
  core.logSet(BENCH, 145, 8);
  core.logSet(BENCH, 155, 2);
  core.logSet(BENCH, 155, 4);
  const sum = core.finishSession();
  assertEqual(sum.personalRecords, [{ exerciseId: BENCH, name: 'Bench Press', weight: 155, reps: 4, previousBest: 150 }]);
});

test('Personal Record uses the id, not the name, so a rename does not hide history', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'p1', 'day-push', 1, 2, [[BENCH, [[150, 3]]]]);
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 120, 3); // plan name may differ from stored 'ex-bench-press' name; id matches
  assertEqual(core.finishSession().personalRecords, []);
});

test('best single-Set Volume is noted separately from the Personal Record', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'p1', 'day-push', 1, 2, [[BENCH, [[150, 3], [100, 8]]]]); // best set volume 800
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 100, 9); // 900 beats 800; weight 100 is no PR
  const sum = core.finishSession();
  assertEqual(sum.personalRecords, []);
  assertEqual(sum.bestSetVolumes, [{ exerciseId: BENCH, name: 'Bench Press', volume: 900, weight: 100, reps: 9, previousBest: 800 }]);
});

test('Personal Records are flagged live on the active Session, per Set', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'p1', 'day-push', 1, 2, [[BENCH, [[150, 3]]]]);
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 150, 5);
  core.logSet(BENCH, 155, 3);
  core.logSet(BENCH, 155, 3); // same weight again: not a new record
  const live = core.getSessionSummary(core.getActiveSession().id);
  assertEqual(live.finishedAt, null);
  assertEqual(live.recordSets[BENCH], [false, true, false]);
});

test('an optional note is kept with the Session', () => {
  const storage = GymLog.createMemoryStorage();
  const core = fCore(storage);
  core.startSession('day-push');
  core.logSet(BENCH, 135, 8);
  const sum = core.finishSession('felt strong');
  assertEqual(sum.note, 'felt strong');
  assertEqual(fCore(storage).getSessionSummary(sum.sessionId).note, 'felt strong');
  core.startSession('day-push');
  assertEqual(core.finishSession().note, '');
  core.setSessionNote(sum.sessionId, 'tired actually');
  assertEqual(core.getSessionSummary(sum.sessionId).note, 'tired actually');
});

test('History: heaviest Set per finished Session for an Exercise, oldest first', () => {
  const storage = GymLog.createMemoryStorage();
  seedFinished(storage, 'a', 'day-push', 1, 10, [[BENCH, [[135, 8], [145, 5], [145, 6]]]]);
  seedFinished(storage, 'b', 'day-push', 11, 20, [[OHP, [[60, 8]]]]);
  seedFinished(storage, 'c', 'day-push', 21, 30, [[BENCH, [[140, 8]]]]);
  const core = fCore(storage);
  core.startSession('day-push'); core.logSet(BENCH, 999, 1); // active Session is not history
  assertEqual(core.getExerciseHistory(BENCH), [
    { sessionId: 'a', finishedAt: 10, weight: 145, reps: 6 },
    { sessionId: 'c', finishedAt: 30, weight: 140, reps: 8 },
  ]);
  assertEqual(core.getExerciseHistory('ex-none'), []);
  assertEqual(core.listFinishedSessions().map((x) => x.sessionId), ['c', 'b', 'a'], 'newest first');
  assertEqual(core.getHistoryExercises().map((x) => x.exerciseId).sort(), [BENCH, OHP]);
});
