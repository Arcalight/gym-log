/* Schedule tests: forecast from plan order, Profile frequency and the last finished Session. Clock = the `now` input. */
(function () {
const sCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const at = (y, m, d, h) => new Date(y, m - 1, d, h === undefined ? 12 : h).getTime();
// Starter plan order: Push, Pull, Legs.
function seedDone(storage, id, dayId, finishedAt, dayName) {
  const list = storage.read('sessions') || [];
  list.push({ id, status: 'finished', startedAt: finishedAt - 3600000, finishedAt, dayId, dayName: dayName || dayId, exercises: [] });
  storage.write('sessions', list);
}
const names = (sch) => [sch.upNext].concat(sch.comingUp).map((x) => x.name);
const dates = (sch) => [sch.upNext].concat(sch.comingUp).map((x) => x.date);

test('schedule: no finished Session -> first Workout Day is up next, today, no last Session', () => {
  const sch = sCore().getSchedule({ now: at(2026, 3, 10) });
  assertEqual(sch.upNext.dayId, 'day-push');
  assertEqual(sch.upNext.date, '2026-03-10');
  assertEqual(sch.lastSession, null);
  assertEqual(sch.upNext.exercises.length, 4);
  assertEqual(sch.upNext.exercises[0].name, 'Bench Press');
});

test('schedule: up next is the day after the last finished Session in plan order, wrapping around', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-pull', at(2026, 3, 9));
  assertEqual(names(sCore(st).getSchedule({ now: at(2026, 3, 10) })).slice(0, 3), ['Legs', 'Push', 'Pull']);
  seedDone(st, 's2', 'day-legs', at(2026, 3, 10, 8));
  assertEqual(sCore(st).getSchedule({ now: at(2026, 3, 10) }).upNext.name, 'Push');
});

test('schedule: doing a day out of order -> up next continues from the day actually done', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', at(2026, 3, 8));
  seedDone(st, 's2', 'day-legs', at(2026, 3, 9)); // skipped Pull
  assertEqual(sCore(st).getSchedule({ now: at(2026, 3, 10) }).upNext.name, 'Push');
});

test('schedule: last Session = latest finishedAt, with whole days ago', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's2', 'day-pull', at(2026, 3, 8), 'Pull');
  seedDone(st, 's1', 'day-push', at(2026, 3, 5), 'Push');
  const sch = sCore(st).getSchedule({ now: at(2026, 3, 10, 9) });
  assertEqual(sch.lastSession.dayName, 'Pull');
  assertEqual(sch.lastSession.daysAgo, 2);
  assertEqual(sch.lastSession.date, '2026-03-08');
  assertEqual(sch.upNext.name, 'Legs');
});

test('schedule: unset frequency defaults to every other day, starting today when overdue', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', at(2026, 3, 1));
  const sch = sCore(st).getSchedule({ now: at(2026, 3, 10) });
  assertEqual(dates(sch).slice(0, 4), ['2026-03-10', '2026-03-12', '2026-03-14', '2026-03-16']);
});

test('schedule: not yet due -> up next waits for the next allowed date', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', at(2026, 3, 10, 7));
  const sch = sCore(st).getSchedule({ now: at(2026, 3, 10) });
  assertEqual(dates(sch).slice(0, 3), ['2026-03-12', '2026-03-14', '2026-03-16']);
  assertEqual(sch.upNext.name, 'Pull');
});

test('schedule: N days a week spreads gaps (2: 3,4  3: 2,2,3  4: 1,2,2,2  5: 1,1,2,1,2)', () => {
  const expect = {
    2: ['2026-03-10', '2026-03-13', '2026-03-17', '2026-03-20'],
    3: ['2026-03-10', '2026-03-12', '2026-03-14', '2026-03-17'],
    4: ['2026-03-10', '2026-03-11', '2026-03-13', '2026-03-15', '2026-03-17'],
    5: ['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-14', '2026-03-15', '2026-03-17'],
  };
  [2, 3, 4, 5].forEach((n) => {
    const c = sCore();
    c.saveProfile({ trainingFrequency: { kind: 'daysPerWeek', days: n } });
    assertEqual(dates(c.getSchedule({ now: at(2026, 3, 10) })).slice(0, expect[n].length), expect[n], n + ' days');
  });
});

test('schedule: every-other-day profile = every 2 days', () => {
  const c = sCore();
  c.saveProfile({ trainingFrequency: { kind: 'everyOtherDay' } });
  assertEqual(dates(c.getSchedule({ now: at(2026, 3, 30) })).slice(0, 3), ['2026-03-30', '2026-04-01', '2026-04-03']);
});

test('schedule: Coming up lists upcoming days with dates, cycling the plan', () => {
  const sch = sCore().getSchedule({ now: at(2026, 3, 10) });
  assertEqual(sch.comingUp.slice(0, 4).map((x) => x.name), ['Pull', 'Legs', 'Push', 'Pull']);
  assertTrue(sch.comingUp.length >= 5);
});

test('schedule: last Session of a deleted day falls back to day name, else first day', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-gone', at(2026, 3, 9), 'Pull'); // id no longer exists, name matches Pull
  assertEqual(sCore(st).getSchedule({ now: at(2026, 3, 10) }).upNext.name, 'Legs');
  const st2 = GymLog.createMemoryStorage();
  seedDone(st2, 's1', 'day-gone', at(2026, 3, 9), 'Nothing');
  assertEqual(sCore(st2).getSchedule({ now: at(2026, 3, 10) }).upNext.name, 'Push');
});

test('schedule: empty plan has no up next', () => {
  const st = GymLog.createMemoryStorage();
  st.write('workoutPlan', { days: [] });
  const sch = sCore(st).getSchedule({ now: at(2026, 3, 10) });
  assertEqual(sch.upNext, null);
  assertEqual(sch.comingUp, []);
});

test('schedule: starting another day does not change the plan', () => {
  const c = sCore();
  const before = JSON.stringify(c.getWorkoutPlan());
  c.startSession('day-legs');
  assertEqual(JSON.stringify(c.getWorkoutPlan()), before);
});

test('calendar month: finished Sessions marked done on their dates, projected days named, today flagged', () => {
  const st = GymLog.createMemoryStorage();
  seedDone(st, 's1', 'day-push', at(2026, 3, 3), 'Push');
  seedDone(st, 's2', 'day-pull', at(2026, 3, 8), 'Pull');
  const m = sCore(st).getCalendarMonth({ year: 2026, month: 3, now: at(2026, 3, 10) });
  assertEqual(m.days.length, 31);
  const d = (n) => m.days[n - 1];
  assertEqual(d(3).done.map((x) => x.dayName), ['Push']);
  assertEqual(d(3).planned, null);
  assertEqual(d(8).done.map((x) => x.dayName), ['Pull']);
  assertEqual(d(10).isToday, true);
  assertEqual(d(9).isToday, false);
  assertEqual(d(10).planned.name, 'Legs');
  assertEqual(d(11).planned, null);
  assertEqual(d(12).planned.name, 'Push');
  assertEqual(d(5).planned, null, 'nothing projected in the past');
  assertEqual(m.firstWeekday, new Date(2026, 2, 1).getDay());
});

test('calendar month: a past or later month works; projections continue into next month', () => {
  const c = sCore();
  const apr = c.getCalendarMonth({ year: 2026, month: 4, now: at(2026, 3, 30) });
  assertEqual(apr.days[0].planned.name, 'Pull'); // Mar 30 Push, Apr 1 Pull
  const feb = c.getCalendarMonth({ year: 2026, month: 2, now: at(2026, 3, 30) });
  assertEqual(feb.days.length, 28);
  assertEqual(feb.days.filter((x) => x.planned).length, 0);
});
})();
