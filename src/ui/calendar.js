(function () {
  let shown = null; // { year, month } being viewed; resets to the current month when the tab is re-opened fresh
  GymLog.ui.registerTab({
    id: 'calendar', label: 'Calendar', icon: GymLog.ui.icons.calendar, title: 'Calendar',
    render(el, { core }) {
      const e = GymLog.ui.esc;
      const now = new Date();
      if (!shown) shown = { year: now.getFullYear(), month: now.getMonth() + 1 };
      const m = core.getCalendarMonth({ year: shown.year, month: shown.month, now: Date.now() });
      const title = new Date(shown.year, shown.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      let cells = '';
      for (let i = 0; i < m.firstWeekday; i++) cells += '<div class="cal-cell blank"></div>';
      m.days.forEach((d, i) => {
        const lines = d.done.map((x) => '<div class="done">&#10003; ' + e(x.dayName) + '</div>').join('') +
          (d.planned ? '<div class="plan">' + e(d.planned.name) + '</div>' : '');
        cells += '<div class="cal-cell' + (d.isToday ? ' today' : '') + (d.done.length ? ' has-done' : '') + '"><span class="n">' + (i + 1) + '</span>' + lines + '</div>';
      });
      el.innerHTML = '<div class="card"><div class="cal-head"><button class="btn btn-icon" data-nav="-1" aria-label="Previous month">&lsaquo;</button><b>' + e(title) + '</b><button class="btn btn-icon" data-nav="1" aria-label="Next month">&rsaquo;</button></div>' +
        '<div class="cal-grid">' +
        ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => '<div class="cal-dow">' + x + '</div>').join('') + cells + '</div>' +
        '<div class="sub mt-3">&#10003; done · italic = forecast (not a commitment)</div></div>';
      el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
        const d = new Date(shown.year, shown.month - 1 + Number(b.dataset.nav), 1);
        shown = { year: d.getFullYear(), month: d.getMonth() + 1 };
        GymLog.ui.show('calendar');
      }));
    },
  });
})();
