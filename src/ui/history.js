/* History tab: finished Sessions, and a per-Exercise chart of the Best Set over time (plain SVG). */
(function () {
  const e = GymLog.ui.esc;

  const TT = GymLog.exerciseTypes;
  // The number plotted for a point: weight, reps or seconds (getExerciseHistory returns one type only, so never a mix).
  const val = (p) => (p.seconds !== undefined ? p.seconds : p.weight !== undefined ? p.weight : p.reps);
  const unit = (p) => ({ weighted: 'lb', bodyweight: 'reps', timed: 'sec' })[TT.typeOf(p)];

  function chart(points) {
    const W = 320, H = 170, L = 38, R = 12, T = 14, B = 24;
    if (!points.length) return '<div class="sub">No Sets logged yet.</div>';
    const ws = points.map(val);
    let lo = Math.min.apply(null, ws), hi = Math.max.apply(null, ws);
    if (lo === hi) { lo -= 5; hi += 5; }
    const x = (i) => L + (points.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (points.length - 1));
    const y = (w) => T + (hi - w) * (H - T - B) / (hi - lo);
    const line = points.map((p, i) => x(i) + ',' + y(val(p))).join(' ');
    const d = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Best Set over time">' +
      '<text x="' + L + '" y="' + (T - 3) + '" font-size="11">' + unit(points[0]) + '</text>' +
      '<text x="' + (L - 6) + '" y="' + (T + 4) + '" text-anchor="end" font-size="11">' + hi + '</text>' +
      '<text x="' + (L - 6) + '" y="' + (H - B + 4) + '" text-anchor="end" font-size="11">' + lo + '</text>' +
      '<line class="axis" x1="' + L + '" y1="' + (H - B) + '" x2="' + (W - R) + '" y2="' + (H - B) + '"/>' +
      '<line class="axis" x1="' + L + '" y1="' + T + '" x2="' + (W - R) + '" y2="' + T + '" stroke-dasharray="3 4"/>' +
      (points.length > 1 ? '<polyline class="ln" points="' + line + '" stroke-linejoin="round" stroke-linecap="round"/>' : '') +
      points.map((p, i) => '<circle class="pt" cx="' + x(i) + '" cy="' + y(val(p)) + '" r="4.5"><title>' + TT.formatSet(TT.typeOf(p), p) + '</title></circle>').join('') +
      '<text x="' + L + '" y="' + (H - 6) + '" font-size="11">' + d(points[0].finishedAt) + '</text>' +
      '<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end" font-size="11">' + d(points[points.length - 1].finishedAt) + '</text></svg>';
  }

  GymLog.ui.registerTab({
    id: 'history', label: 'History', icon: GymLog.ui.icons.history, title: 'History',
    render(el, { core }) {
      const sessions = core.listFinishedSessions();
      const exercises = core.getHistoryExercises();
      if (!sessions.length) { el.innerHTML = '<div class="empty card"><h2>No Sessions yet</h2><p>Finished Sessions appear here.</p></div>'; return; }
      el.innerHTML = '<div class="card"><div class="card-title">Best Set over time</div><div class="row"><select class="input" id="exsel" aria-label="Exercise">' +
        exercises.map((x) => '<option value="' + e(x.exerciseId) + '">' + e(x.name) + '</option>').join('') +
        '</select></div><div id="chart" class="chart mt-3"></div></div><div class="section-label">Sessions</div>' +
        sessions.map((s) => '<button class="card tap" data-s="' + e(s.sessionId) + '"><div class="ex-head"><b class="grow">' + e(s.dayName) + '</b><span class="sub">' +
          new Date(s.finishedAt).toLocaleDateString() + '</span></div><div class="sub">' + s.totalSets + (s.totalSets === 1 ? ' Set, ' : ' Sets, ') + GymLog.ui.fmtDuration(s.durationMs) +
          (s.personalRecords.length ? ' · ' + s.personalRecords.length + ' PR' : '') + '</div></button>').join('');
      const sel = el.querySelector('#exsel'), ch = el.querySelector('#chart');
      const draw = () => { ch.innerHTML = chart(core.getExerciseHistory(sel.value)); };
      sel.addEventListener('change', draw);
      draw();
      el.querySelectorAll('[data-s]').forEach((c) => c.addEventListener('click', () => GymLog.ui.openSummary(c.dataset.s, 'history')));
    },
  });
})();
