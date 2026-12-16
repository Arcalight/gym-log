/* Session Summary screen. Thin layer over the core's summary operations. */
(function () {
  const e = GymLog.ui.esc;
  const fmtDur = GymLog.ui.fmtDuration;
  const TT = GymLog.exerciseTypes;
  const UNIT = { weighted: 'lb', bodyweight: 'reps', timed: 'sec' };
  const round = (n) => Math.round(n * 100) / 100;
  // A Best Set in the unit of its type: '135 x 8', '20 reps', '45 sec'.
  const setText = (type, b) => (type === 'weighted' ? round(b.weight) + ' lb \u00d7 ' + b.reps : TT.formatSet(type, b)); // '145 lb \u00d7 8', '15 reps', '30 sec'
  const stat = (label, value) => '<div class="stat"><span class="sub">' + label + '</span><span class="t-num-lg">' + value + '</span></div>';

  function openSummary(sessionId, back) {
    GymLog.ui.openScreen('Session Summary', (el, { core }) => {
      const s = core.getSessionSummary(sessionId);
      const chg = (c) => (c.kind === 'new' ? 'new' : c.kind === 'same' ? 'same' : c.kind + ' ' + c.amount + (c.unit === 'lb' ? ' lb' : c.unit === 'sec' ? ' sec' : (c.amount === 1 ? ' rep' : ' reps')));
      el.innerHTML = '<div class="card"><h2 class="t-heading">' + e(s.dayName) + '</h2>' +
        '<div class="stat-grid">' + stat('Duration', fmtDur(s.durationMs)) + stat('Sets', s.totalSets) + '</div></div>' +
        (s.exercises.length ? '<div class="card"><div class="card-title">Best Sets</div><div class="list" id="bestsets">' + s.exercises.map((x) =>
          '<div class="list-row"><span class="grow t-label">' + e(x.name) + '</span><span class="val"><b>' + setText(TT.typeOf(x), x.bestSet) + '</b><br>' + chg(x.change) + '</span></div>').join('') + '</div></div>' : '') +
        (s.personalRecords.length ? '<div class="card"><div class="card-title">Personal Records</div><div class="list">' + s.personalRecords.map((p) =>
          '<div class="list-row" id="pr"><span class="chip pr">&#127942; PR</span><span class="grow t-label">' + e(p.name) + '</span><span class="val"><b>' + setText(TT.typeOf(p), p) + '</b><br>was ' + round(p.previousBest) + ' ' + UNIT[TT.typeOf(p)] + '</span></div>').join('') + '</div></div>' : '') +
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
