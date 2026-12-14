/* History tab: finished Sessions, and a per-Exercise chart of the heaviest Set over time (plain SVG). */
(function () {
  const e = GymLog.ui.esc;

  function chart(points) {
    const W = 320, H = 150, L = 38, R = 10, T = 12, B = 22;
    if (!points.length) return '<div class="sub">No Sets logged yet.</div>';
    const ws = points.map((p) => p.weight);
    let lo = Math.min.apply(null, ws), hi = Math.max.apply(null, ws);
    if (lo === hi) { lo -= 5; hi += 5; }
    const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (points.length - 1));
    const y = (w) => T + (hi - w) * (H - T - B) / (hi - lo);
    const line = points.map((p, i) => x(i) + ',' + y(p.weight)).join(' ');
    const d = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Heaviest Set over time">' +
      '<text x="' + (L - 4) + '" y="' + (T + 4) + '" text-anchor="end" font-size="10" fill="#666">' + hi + '</text>' +
      '<text x="' + (L - 4) + '" y="' + (H - B) + '" text-anchor="end" font-size="10" fill="#666">' + lo + '</text>' +
      '<line x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - R) + '" y2="' + (H - B) + '" stroke="#ccc"/>' +
      (points.length > 1 ? '<polyline points="' + line + '" fill="none" stroke="#0a58b8" stroke-width="2"/>' : '') +
      points.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.weight) + '" r="4" fill="#0a58b8"><title>' + p.weight + ' lb x ' + p.reps + '</title></circle>').join('') +
      '<text x="' + L + '" y="' + (H - 6) + '" font-size="10" fill="#666">' + d(points[0].finishedAt) + '</text>' +
      '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="10" fill="#666">' + d(points[points.length - 1].finishedAt) + '</text></svg>';
  }

  GymLog.ui.registerTab({
    id: 'history', label: 'History', icon: '&#128200;', title: 'History',
    render(el, { core }) {
      const sessions = core.listFinishedSessions();
      const exercises = core.getHistoryExercises();
      if (!sessions.length) { el.innerHTML = '<div class="card sub">Finished Sessions appear here.</div>'; return; }
      el.innerHTML = '<div class="card"><b>Heaviest Set over time</b><div class="row"><select id="exsel">' +
        exercises.map((x) => '<option value="' + e(x.exerciseId) + '">' + e(x.name) + '</option>').join('') +
        '</select></div><div id="chart"></div></div><div class="sub">Sessions</div>' +
        sessions.map((s) => '<div class="card" data-s="' + e(s.sessionId) + '"><b>' + e(s.dayName) + '</b> <span class="sub">' +
          new Date(s.finishedAt).toLocaleDateString() + '</span><div class="sub">' + s.totalSets + ' Sets, ' + Math.round(s.volume) + ' lb Volume' +
          (s.personalRecords.length ? ', ' + s.personalRecords.length + ' PR' : '') + '</div></div>').join('');
      const sel = el.querySelector('#exsel'), ch = el.querySelector('#chart');
      const draw = () => { ch.innerHTML = chart(core.getExerciseHistory(sel.value)); };
      sel.addEventListener('change', draw);
      draw();
      el.querySelectorAll('[data-s]').forEach((c) => c.addEventListener('click', () => GymLog.ui.openSummary(c.dataset.s, 'history')));
    },
  });
})();
