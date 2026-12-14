GymLog.ui.registerTab({
  id: 'today', label: 'Today', icon: '&#127947;', title: 'Today',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    const active = core.getActiveSession();
    if (active) { GymLog.ui.openSession(); return; }
    const sch = core.getSchedule({ now: Date.now() });
    const fmt = (iso) => { const p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };
    const ago = (n) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago');
    let html = '';
    if (sch.upNext) {
      const u = sch.upNext;
      html += '<div class="card"><div class="sub">Up next &middot; ' + e(fmt(u.date)) + '</div><h2 style="margin:4px 0 8px">' + e(u.name) + '</h2>' +
        u.exercises.map((x) => '<div class="row"><span>' + e(x.name) + '</span><span class="sub" style="margin-left:auto">' + x.sets + ' x ' + x.reps + ' @ ' + x.weight + ' lb</span></div>').join('') +
        '<div class="sub" style="margin-top:8px">' + (sch.lastSession ? 'Last Session: ' + e(sch.lastSession.dayName) + ', ' + ago(sch.lastSession.daysAgo) : 'No Sessions yet') + '</div>' +
        '<button class="primary" style="width:100%;font-size:18px;padding:16px;margin-top:10px" data-start="' + e(u.dayId) + '">Start ' + e(u.name) + '</button></div>';
      if (sch.comingUp.length) {
        html += '<div class="card"><b>Coming up</b>' + sch.comingUp.map((c) =>
          '<div class="row"><span>' + e(c.name) + '</span><span class="sub" style="margin-left:auto">' + e(fmt(c.date)) + '</span></div>').join('') +
          '<div class="sub" style="margin-top:8px">A forecast, not a commitment.</div></div>';
      }
    } else {
      html += '<div class="card sub">No Workout Days yet. Add some in the Plan tab.</div>';
    }
    const days = core.getWorkoutPlan().days;
    if (days.length) {
      html += '<div class="card"><button data-choose style="width:100%">Choose another day</button><div data-sheet hidden>' +
        days.map((d) => '<div class="row"><span>' + e(d.name) + '</span><button class="primary" style="margin-left:auto" data-start="' + e(d.id) + '">Start</button></div>').join('') +
        '<div class="sub" style="margin-top:8px">Starting a different day never changes your plan.</div></div></div>';
    }
    el.innerHTML = html;
    const sheet = el.querySelector('[data-sheet]');
    const choose = el.querySelector('[data-choose]');
    if (choose) choose.addEventListener('click', () => { sheet.hidden = !sheet.hidden; });
    el.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => {
      core.startSession(b.dataset.start);
      GymLog.ui.openSession();
    }));
  },
});
