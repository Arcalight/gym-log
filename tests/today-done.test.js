/* Today after a finished workout: recap of the Session finished today, and what is next. Clock = the `now` input. */
(function () {
const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const at = (y, m, d, h) => new Date(y, m - 1, d, h === undefined ? 12 : h).getTime();
function seedDone(storage, id, dayId, dayName, finishedAt, sets) {
  const list = storage.read('sessions') || [];
  list.push({ id, status: 'finished', startedAt: finishedAt - 3600000, finishedAt, dayId, dayName,
    exercises: [{ exerciseId: 'ex-bench-press', name: 'Bench Press', target: { sets: 3, reps: 8, weight: 135 }, sets }] });
  storage.write('sessions', list);
}

test('today recap: nothing finished today -> null', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', 'Push', at(2026, 3, 9), [{ weight: 135, reps: 8 }]);
  assertEqual(mk(st).getTodayRecap({ now: at(2026, 3, 10) }), null);
  assertEqual(mk().getTodayRecap({ now: at(2026, 3, 10) }), null);
});

test('today recap: a Session finished today gives day, Sets, duration, next day with weekday', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', 'Push', at(2026, 3, 10, 8), [{ weight: 100, reps: 10 }, { weight: 100, reps: 5 }]);
  const r = mk(st).getTodayRecap({ now: at(2026, 3, 10, 20) });
  assertEqual([r.sessionId, r.dayName, r.totalSets, r.durationMs], ['s1', 'Push', 2, 3600000]);
  assertEqual(r.personalRecords, []);
  assertEqual(r.next.name, 'Pull');
  assertEqual(r.next.weekday, 'Thursday'); // 2 days after Tuesday 10 March 2026
});

test('today recap: lists Personal Records from the Session Summary', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', 'Push', at(2026, 3, 3, 8), [{ weight: 100, reps: 8 }]);
  seedDone(st, 's2', 'day-push', 'Push', at(2026, 3, 10, 8), [{ weight: 110, reps: 6 }]);
  const r = mk(st).getTodayRecap({ now: at(2026, 3, 10, 20) });
  assertEqual(r.personalRecords, [{ name: 'Bench Press', weight: 110, reps: 6 }]);
});

test('today recap: the most recent Session finished today wins; a Session in progress does not count', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', 'Push', at(2026, 3, 10, 7), [{ weight: 100, reps: 1 }]);
  seedDone(st, 's2', 'day-pull', 'Pull', at(2026, 3, 10, 9), [{ weight: 50, reps: 1 }]);
  assertEqual(mk(st).getTodayRecap({ now: at(2026, 3, 10, 20) }).sessionId, 's2');
  const c = mk();
  c.startSession('day-push');
  assertEqual(c.getTodayRecap({ now: Date.now() }), null);
});
})();
