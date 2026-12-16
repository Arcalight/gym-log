GymLog.ui.registerTab({
  id: 'today', label: 'Today', icon: GymLog.ui.icons.today, title: 'Today',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    const active = core.getActiveSession();
    if (active) { GymLog.ui.openSession(); return; }
    const sch = core.getSchedule({ now: Date.now() });
    const fmt = (iso) => { const p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); };
    const ago = (n) => (n <= 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago');
    const greeting = core.getGreeting({ now: Date.now() });
    let html = (greeting ? '<p class="greeting">' + e(greeting) + '</p>' : '') + GymLog.ui.adjustUndoCard(core);
    const recap = core.getTodayRecap({ now: Date.now() });
    if (recap) {
      // A Session was finished today: show how it went, not a big card for the next day.
      const money = (n) => Math.round(n).toLocaleString();
      html += '<button class="card tap" data-recap="' + e(recap.sessionId) + '"><div class="card-title">Done today</div><h2 class="upnext-name">' + e(recap.dayName) + '</h2>' +
        '<div class="chips"><span class="chip">' + recap.totalSets + (recap.totalSets === 1 ? ' Set' : ' Sets') + ' logged</span><span class="chip">Volume ' + money(recap.volume) + ' lb</span>' +
        recap.personalRecords.map((r) => '<span class="chip pr">&#127942; ' + e(r.name) + ' ' + r.weight + ' lb</span>').join('') + '</div>' +
        '<div class="sub">Tap for the full Summary</div>' +
        (recap.next ? '<div class="sub mt-3">Next: ' + e(recap.next.name) + ', ' + e(recap.next.weekday) + '</div>' : '') + '</button>';
      const later = [sch.upNext].concat(sch.comingUp).filter(Boolean).slice(0, 3);
      if (later.length) {
        html += '<div class="card"><div class="card-title">Coming up</div><div class="list">' + later.map((c) =>
          '<div class="list-row"><span class="grow">' + e(c.name) + '</span><span class="val">' + e(fmt(c.date)) + '</span></div>').join('') +
          '</div><div class="sub mt-3">A forecast, not a commitment. See the Calendar tab for more.</div></div>';
      }
    } else if (sch.upNext) {
      const u = sch.upNext;
      const held = core.getTodayVersion(u.dayId); // "Use for today only": revised Exercises, held until Start or Back to normal plan
      html += '<div class="card"><div class="sub">Up next · ' + e(fmt(u.date)) + '</div><h2 class="upnext-name">' + e(u.name) + '</h2>' +
        (held ? '<div class="chips"><span class="chip good">Adjusted for today</span></div>' : '') + '<div class="list">' +
        (held ? held.exercises : u.exercises).map((x) => '<div class="list-row"><span class="grow">' + GymLog.ui.guideLink(x.name) + '</span><span class="val">' + x.sets + ' × ' + x.reps + ' @ ' + x.weight + ' lb</span></div>').join('') +
        '</div><div class="sub mt-3">' + (sch.lastSession ? 'Last Session: ' + e(sch.lastSession.dayName) + ', ' + ago(sch.lastSession.daysAgo) : 'No Sessions yet') + '</div>' +
        '<button class="btn btn-primary btn-lg btn-block mt-3" data-start="' + e(u.dayId) + '">Start ' + e(u.name) + '</button>' +
        (held ? '<button class="btn btn-ghost btn-block mt-3" data-normal>Back to normal plan</button>' : '') +
        '<button class="btn btn-secondary btn-block mt-3" data-adjust="' + e(u.dayId) + '">Adjust with Claude</button></div>';
      if (sch.comingUp.length) {
        const up = sch.comingUp.slice(0, 3); // UI cap; the full forecast is on the Calendar tab
        html += '<div class="card"><div class="card-title">Coming up</div><div class="list">' + up.map((c) =>
          '<div class="list-row"><span class="grow">' + e(c.name) + '</span><span class="val">' + e(fmt(c.date)) + '</span></div>').join('') +
          '</div><div class="sub mt-3">A forecast, not a commitment. See the Calendar tab for more.</div></div>';
      }
    } else {
      html += '<div class="empty card"><h2>No Workout Days yet</h2><p>Add some in the Plan tab to get started.</p></div>';
    }
    const days = core.getWorkoutPlan().days;
    if (days.length) {
      html += '<div class="card"><button class="btn ' + (recap ? 'btn-ghost' : 'btn-secondary') + ' btn-block" data-choose aria-expanded="false">' + (recap ? 'Start another workout' : 'Choose another day') + '</button><div data-sheet hidden><div class="list mt-3">' +
        days.map((d) => '<div class="list-row"><span class="grow t-label">' + e(d.name) + '</span><button class="btn btn-secondary btn-sm" data-start="' + e(d.id) + '">Start</button></div>').join('') +
        '</div><div class="sub mt-3">Starting a different day never changes your plan.</div></div></div>';
    }
    el.innerHTML = html + GymLog.ui.feedbackButton();
    GymLog.ui.bindFeedbackButton(el, 'Today');
    GymLog.ui.bindAdjustUndo(el, core, () => GymLog.ui.show('today'));
    const rc = el.querySelector('[data-recap]');
    if (rc) rc.addEventListener('click', () => GymLog.ui.openSummary(rc.dataset.recap, 'today'));
    const sheet = el.querySelector('[data-sheet]');
    const choose = el.querySelector('[data-choose]');
    if (choose) choose.addEventListener('click', () => { sheet.hidden = !sheet.hidden; choose.setAttribute('aria-expanded', String(!sheet.hidden)); });
    const normal = el.querySelector('[data-normal]');
    if (normal) normal.addEventListener('click', () => { core.clearTodayVersion(); GymLog.ui.show('today'); });
    el.querySelectorAll('[data-adjust]').forEach((b) => b.addEventListener('click', () => GymLog.ui.openAdjust({ dayId: b.dataset.adjust })));
    el.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => {
      core.startSession(b.dataset.start);
      GymLog.ui.openSession();
    }));
  },
});
