GymLog.ui.registerTab({
  id: 'today', label: 'Today', icon: '&#127947;', title: 'Today',
  render(el, { core }) {
    const day = core.getWorkoutPlan().days[0];
    const e = GymLog.ui.esc;
    el.innerHTML = '<div class="card"><b>Up next: ' + e(day.name) + '</b><div class="sub">Starting a Session arrives in a later ticket.</div>' +
      day.exercises.map((x) => '<div class="row"><span>' + e(x.name) + '</span><span class="sub" style="margin-left:auto">' + x.sets + ' x ' + x.reps + '</span></div>').join('') + '</div>';
  },
});
