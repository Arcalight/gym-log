GymLog.ui.registerTab({
  id: 'plan', label: 'Plan', icon: '&#128203;', title: 'Plan',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    el.innerHTML = core.getWorkoutPlan().days.map((d) =>
      '<div class="card"><b>' + e(d.name) + '</b>' +
      d.exercises.map((x) => '<div class="row"><span>' + e(x.name) + '</span><span class="sub" style="margin-left:auto">' + x.sets + ' x ' + x.reps + ' @ ' + x.weight + ' lb</span></div>').join('') + '</div>').join('');
  },
});
