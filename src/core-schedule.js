/* Core module: Schedule. A forecast derived from plan order, Profile training frequency and the last finished
   Session. It is never stored and never a commitment: it is recomputed from "now" each time.
   Up next = the Workout Day after the day of the most recent finished Session, in plan order (first day if none).
   The last Session's day is found by id, then by its recorded name (renamed/deleted day), else the plan restarts.
   Dates are local calendar days 'YYYY-MM-DD'. Spacing: every other day = 2 days (also the default when unset);
   N days a week = gaps floor((i+1)*7/N)-floor(i*7/N), e.g. 3/week = 2,2,3 and 5/week = 1,1,2,1,2.
   The forecast starts at the later of today and (last finished date + first gap), so a missed day shifts every
   later day forward and nothing is projected in the past. */
(function () {
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const key = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const startOfDay = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const diffDays = (a, b) => Math.round((b.getTime() - a.getTime()) / 86400000);
  const DEFAULT_HORIZON = 8;

  function gapsFor(freq) {
    if (freq && freq.kind === 'daysPerWeek' && freq.days >= 2) {
      const n = freq.days, out = [];
      for (let i = 0; i < n; i++) out.push(Math.floor(((i + 1) * 7) / n) - Math.floor((i * 7) / n));
      return out;
    }
    return [2];
  }

  GymLog.registerCoreModule('schedule', (ctx) => {
    const sessions = () => (ctx.storage.read('sessions') || []).filter((s) => s.status === 'finished');
    const profile = () => ctx.storage.read('profile') || {};

    function lastFinished() {
      let last = null;
      sessions().forEach((s) => { if (!last || s.finishedAt >= last.finishedAt) last = s; });
      return last;
    }

    // Returns { today, last, projection(untilDate) } where projection lists {date, day} from up next onward.
    function forecast(nowMs, count, untilKey) {
      const days = ctx.getPlan().days;
      const today = startOfDay(nowMs);
      const last = lastFinished();
      const gaps = gapsFor(profile().trainingFrequency);
      let idx = 0, date = today;
      if (last) {
        let li = days.findIndex((d) => d.id === last.dayId);
        if (li < 0) li = days.findIndex((d) => d.name === last.dayName);
        idx = li < 0 ? 0 : (li + 1) % Math.max(days.length, 1);
        const due = addDays(startOfDay(last.finishedAt), gaps[0]);
        if (due > today) date = due;
      }
      const out = [];
      if (!days.length) return { today, last, items: out };
      for (let i = 0; ; i++) {
        if (count !== undefined && out.length >= count) break;
        if (untilKey !== undefined && key(date) > untilKey) break;
        if (out.length > 400) break;
        out.push({ date: key(date), day: days[(idx + i) % days.length] });
        date = addDays(date, gaps[i % gaps.length]);
      }
      return { today, last, items: out };
    }

    const brief = (it) => ({ date: it.date, dayId: it.day.id, name: it.day.name });

    return {
      // { upNext: {date, dayId, name, exercises} | null, lastSession: {...} | null, comingUp: [{date, dayId, name}] }
      getSchedule({ now } = {}) {
        const nowMs = now === undefined ? Date.now() : now;
        const { today, last, items } = forecast(nowMs, DEFAULT_HORIZON);
        const upNext = items.length ? Object.assign(brief(items[0]), { exercises: ctx.copy(items[0].day.exercises) }) : null;
        const lastSession = last && {
          sessionId: last.id, dayId: last.dayId, dayName: last.dayName, finishedAt: last.finishedAt,
          date: key(new Date(last.finishedAt)), daysAgo: diffDays(startOfDay(last.finishedAt), today),
        };
        return { upNext, lastSession, comingUp: items.slice(1).map(brief) };
      },
      // Month grid data: days[] each { date, done: [{sessionId, dayId, dayName}], planned: {dayId, name} | null, isToday }.
      getCalendarMonth({ year, month, now } = {}) {
        const nowMs = now === undefined ? Date.now() : now;
        const n = new Date(year, month, 0).getDate();
        const first = key(new Date(year, month - 1, 1)), lastKey = key(new Date(year, month - 1, n));
        const { today, items } = forecast(nowMs, undefined, lastKey);
        const todayKey = key(today);
        const done = sessions();
        const result = [];
        for (let d = 1; d <= n; d++) {
          const k = year + '-' + pad(month) + '-' + pad(d);
          const hit = items.find((it) => it.date === k);
          result.push({
            date: k, isToday: k === todayKey,
            done: done.filter((s) => key(new Date(s.finishedAt)) === k).map((s) => ({ sessionId: s.id, dayId: s.dayId, dayName: s.dayName })),
            planned: hit ? { dayId: hit.day.id, name: hit.day.name } : null,
          });
        }
        return { year, month, firstWeekday: new Date(year, month - 1, 1).getDay(), days: result, first };
      },
    };
  });
})();
