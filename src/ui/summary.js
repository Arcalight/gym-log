/* Session Summary screen. Thin layer over the core's summary operations. */
(function () {
  const e = GymLog.ui.esc;
  const fmtDur = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
  const lb = (n) => Math.round(n * 100) / 100 + ' lb';
  const stat = (label, value) => '<div class="stat"><span class="sub">' + label + '</span><span class="t-num-lg">' + value + '</span></div>';

  function openSummary(sessionId, back) {
    GymLog.ui.openScreen('Session Summary', (el, { core }) => {
      const s = core.getSessionSummary(sessionId);
      const c = s.comparison;
      const cmp = !c ? 'First ' + e(s.dayName) + ' Session, nothing to compare yet.'
        : (c.difference === 0 ? 'Same Volume as' : lb(Math.abs(c.difference)) + (c.difference > 0 ? ' more' : ' less') + ' Volume than') + ' your last ' + e(s.dayName) + ' Session (' + lb(c.previousVolume) + ').';
      el.innerHTML = '<div class="card"><h2 class="t-heading">' + e(s.dayName) + '</h2>' +
        '<div class="stat-grid">' + stat('Duration', fmtDur(s.durationMs)) + stat('Exercises done', s.exercisesDone) + stat('Sets', s.totalSets) + stat('Volume', lb(s.volume)) + '</div>' +
        '<div class="sub mt-3" id="cmp">' + cmp + '</div></div>' +
        (s.personalRecords.length ? '<div class="card"><div class="card-title">Personal Records</div><div class="list">' + s.personalRecords.map((p) =>
          '<div class="list-row" id="pr"><span class="chip pr">&#127942; PR</span><span class="grow t-label">' + e(p.name) + '</span><span class="val"><b>' + p.weight + ' lb × ' + p.reps + '</b><br>was ' + p.previousBest + ' lb</span></div>').join('') + '</div></div>' : '') +
        (s.bestSetVolumes.length ? '<div class="card"><div class="card-title">Best single-Set Volume</div><div class="list">' + s.bestSetVolumes.map((p) =>
          '<div class="list-row"><span class="grow">' + e(p.name) + '<br><span class="sub">' + p.weight + ' × ' + p.reps + ' = ' + lb(p.volume) + '</span></span><span class="val">was ' + lb(p.previousBest) + '</span></div>').join('') + '</div></div>' : '') +
        '<div class="card"><label class="field" for="note">Note (optional)</label>' +
        '<textarea id="note" class="input" rows="3">' + e(s.note) + '</textarea>' +
        '<div class="row"><button class="btn btn-secondary" id="savenote">Save note</button><span class="sub" id="saved" role="status"></span></div></div>' +
        '<button class="btn btn-primary btn-lg btn-block" id="done">Done</button>';
      el.querySelector('#savenote').addEventListener('click', () => {
        core.setSessionNote(sessionId, el.querySelector('#note').value);
        el.querySelector('#saved').textContent = 'Saved';
      });
      el.querySelector('#done').addEventListener('click', () => {
        const v = el.querySelector('#note').value.trim();
        if (v !== s.note) core.setSessionNote(sessionId, v);
        GymLog.ui.show(back || 'today');
      });
    });
  }
  GymLog.ui.openSummary = openSummary;
})();
