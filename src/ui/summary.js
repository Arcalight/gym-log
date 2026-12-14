/* Session Summary screen. Thin layer over the core's summary operations. */
(function () {
  const e = GymLog.ui.esc;
  const fmtDur = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };
  const lb = (n) => Math.round(n * 100) / 100 + ' lb';

  function openSummary(sessionId, back) {
    GymLog.ui.openScreen('Session Summary', (el, { core }) => {
      const s = core.getSessionSummary(sessionId);
      const c = s.comparison;
      const cmp = !c ? 'First ' + e(s.dayName) + ' Session, nothing to compare yet.'
        : (c.difference === 0 ? 'Same Volume as' : lb(Math.abs(c.difference)) + (c.difference > 0 ? ' more' : ' less') + ' Volume than') + ' your last ' + e(s.dayName) + ' Session (' + lb(c.previousVolume) + ').';
      el.innerHTML = '<div class="card"><b>' + e(s.dayName) + '</b>' +
        '<div class="row"><span>Duration</span><b>' + fmtDur(s.durationMs) + '</b></div>' +
        '<div class="row"><span>Exercises done</span><b>' + s.exercisesDone + '</b></div>' +
        '<div class="row"><span>Sets</span><b>' + s.totalSets + '</b></div>' +
        '<div class="row"><span>Volume</span><b>' + lb(s.volume) + '</b></div>' +
        '<div class="sub" id="cmp">' + cmp + '</div></div>' +
        (s.personalRecords.length ? '<div class="card"><b>Personal Records</b>' + s.personalRecords.map((p) =>
          '<div id="pr">&#127942; ' + e(p.name) + ': ' + p.weight + ' lb x ' + p.reps + ' <span class="sub">(was ' + p.previousBest + ' lb)</span></div>').join('') + '</div>' : '') +
        (s.bestSetVolumes.length ? '<div class="card"><b>Best single-Set Volume</b>' + s.bestSetVolumes.map((p) =>
          '<div>' + e(p.name) + ': ' + p.weight + ' x ' + p.reps + ' = ' + lb(p.volume) + ' <span class="sub">(was ' + lb(p.previousBest) + ')</span></div>').join('') + '</div>' : '') +
        '<div class="card"><label class="sub" for="note">Note (optional)</label>' +
        '<textarea id="note" rows="3" style="width:100%;box-sizing:border-box">' + e(s.note) + '</textarea>' +
        '<button class="primary" id="savenote">Save note</button> <span class="sub" id="saved"></span></div>' +
        '<div class="row"><button class="primary" id="done">Done</button></div>';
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
