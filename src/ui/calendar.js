(function () {
  let shown = null; // { year, month } being viewed; resets to the current month when the tab is re-opened fresh
  GymLog.ui.registerTab({
    id: 'calendar', label: 'Calendar', icon: '&#128197;', title: 'Calendar',
    render(el, { core }) {
      const e = GymLog.ui.esc;
      const now = new Date();
      if (!shown) shown = { year: now.getFullYear(), month: now.getMonth() + 1 };
      const m = core.getCalendarMonth({ year: shown.year, month: shown.month, now: Date.now() });
      const title = new Date(shown.year, shown.month - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      let cells = '';
      for (let i = 0; i < m.firstWeekday; i++) cells += '<div></div>';
      m.days.forEach((d, i) => {
        const bg = d.isToday ? 'background:#0a84ff22;outline:2px solid #0a84ff;' : '';
        const lines = d.done.map((x) => '<div style="color:#1a7f37">&#10003; ' + e(x.dayName) + '</div>').join('') +
          (d.planned ? '<div class="sub" style="font-style:italic">' + e(d.planned.name) + '</div>' : '');
        cells += '<div style="min-height:56px;border-radius:8px;padding:3px;font-size:11px;overflow:hidden;' + bg + '"><b>' + (i + 1) + '</b>' + lines + '</div>';
      });
      el.innerHTML = '<div class="card"><div class="row"><button data-nav="-1">&lsaquo;</button><b style="flex:1;text-align:center">' + e(title) + '</b><button data-nav="1">&rsaquo;</button></div>' +
        '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-top:8px">' +
        ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => '<div class="sub" style="text-align:center">' + x + '</div>').join('') + cells + '</div>' +
        '<div class="sub" style="margin-top:8px">&#10003; done &middot; italic = forecast (not a commitment)</div></div>';
      el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
        const d = new Date(shown.year, shown.month - 1 + Number(b.dataset.nav), 1);
        shown = { year: d.getFullYear(), month: d.getMonth() + 1 };
        GymLog.ui.show('calendar');
      }));
    },
  });
})();
