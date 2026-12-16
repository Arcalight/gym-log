/* Core module: Today after a finished workout. getTodayRecap({ now }) returns null unless a Session was finished on
   the local calendar day of `now`; otherwise a short recap built from that Session's Summary plus the next Workout Day.
   Nothing is stored. Clock = the `now` input, like getSchedule. */
(function () {
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

  GymLog.registerCoreModule('today', (ctx) => ({
    getTodayRecap({ now } = {}) {
      const nowMs = now === undefined ? Date.now() : now;
      let last = null;
      (ctx.storage.read('sessions') || []).forEach((s) => {
        if (s.status === 'finished' && dayKey(s.finishedAt) === dayKey(nowMs) && (!last || s.finishedAt >= last.finishedAt)) last = s;
      });
      if (!last) return null;
      const sum = ctx.api.getSessionSummary(last.id);
      const up = ctx.api.getSchedule({ now: nowMs }).upNext;
      let next = null;
      if (up) {
        const p = up.date.split('-');
        next = { dayId: up.dayId, name: up.name, date: up.date, weekday: WEEKDAYS[new Date(+p[0], +p[1] - 1, +p[2]).getDay()] };
      }
      return {
        sessionId: last.id, dayName: last.dayName, totalSets: sum.totalSets, durationMs: sum.durationMs,
        personalRecords: sum.personalRecords.map((r) => {
          const o = { name: r.name }; // Weighted: weight and reps; Bodyweight: type and reps; Timed: type and seconds
          ['type', 'weight', 'reps', 'seconds'].forEach((k) => { if (r[k] !== undefined) o[k] = r[k]; });
          return o;
        }), next,
      };
    },
  }));
})();
