GymLog.ui.registerTab({
  id: 'today', label: 'Today', icon: '&#127947;', title: 'Today',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    const active = core.getActiveSession();
    if (active) { GymLog.ui.openSession(); return; }
    const days = core.getWorkoutPlan().days;
    el.innerHTML = days.map((day) => '<div class="card"><b>' + e(day.name) + '</b>' +
      day.exercises.map((x) => '<div class="row"><span>' + e(x.name) + '</span><span class="sub" style="margin-left:auto">' + x.sets + ' x ' + x.reps + '</span></div>').join('') +
      '<div class="row"><button class="primary" data-start="' + e(day.id) + '">Start ' + e(day.name) + '</button></div></div>').join('');
    el.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => {
      core.startSession(b.dataset.start);
      GymLog.ui.openSession();
    }));
  },
});
