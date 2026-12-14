/* Session screen and in-progress banner. Thin layer over the core's Session operations. */
(function () {
  const e = GymLog.ui.esc;
  const fmt = (s) => s.weight + '\u00d7' + s.reps;

  function openSession() {
    GymLog.ui.openScreen('Session', (el, { core }) => {
      const s = core.getActiveSession();
      if (!s) { GymLog.ui.show('today'); return; }
      const rec = core.getSessionSummary(s.id).recordSets;
      const lib = core.getExerciseLibrary();
      el.innerHTML = '<div class="sub">' + e(s.dayName) + '</div>' + s.exercises.map((x, i) => x.skipped ?
        '<div class="card" data-ex="' + i + '"><b>' + e(x.name) + '</b> <span class="sub">Skipped</span> <button class="link" data-unskip>undo skip</button></div>' :
        '<div class="card" data-ex="' + i + '"><b>' + e(x.name) + '</b> <button class="link" data-swap>Swap</button>' + (x.sets.length ? '' : ' <button class="link" data-skip>Skip</button>') +
        '<div class="sub">Target ' + x.target.sets + ' x ' + x.target.reps + ' at ' + x.target.weight + ' lb</div>' +
        '<div class="sub">Last time: ' + (x.lastTime.length ? x.lastTime.map(fmt).join(', ') : 'none') + '</div>' +
        '<div class="chips">' + (x.sets.map((t, k) => '<span class="chip">' + fmt(t) + (rec[x.exerciseId][k] ? ' &#127942; PR' : '') + '</span>').join('') || '<span class="sub">No Sets yet</span>') +
        (x.sets.length ? '<button class="link" data-undo>undo</button>' : '') + '</div>' +
        '<div class="row"><div class="stepper"><button data-w="-5" aria-label="Weight down">-</button><output data-wv>' + x.prefill.weight + '</output><button data-w="5" aria-label="Weight up">+</button><span class="sub">lb</span></div></div>' +
        '<div class="row"><div class="stepper"><button data-r="-1" aria-label="Reps down">-</button><output data-rv>' + x.prefill.reps + '</output><button data-r="1" aria-label="Reps up">+</button><span class="sub">reps</span></div>' +
        '<button class="primary" data-log style="margin-left:auto">Log Set</button></div></div>').join('') +
        '<div class="row"><button class="link" id="add-ex">+ Add exercise</button><button class="link" id="switch-day">Switch day</button></div>' +
        '<div id="change-panel"></div><datalist id="lib">' + lib.map((l) => '<option value="' + e(l.name) + '">').join('') + '</datalist>' +
        '<div class="row"><button class="primary" id="finish">Finish Session</button><button class="danger" id="discard">Discard Session</button></div>';
      const run = (fn) => { try { fn(); openSession(); } catch (err) { alert(err.message); } };
      const panel = el.querySelector('#change-panel');
      const askName = (label, go) => {
        panel.innerHTML = '<div class="row"><input id="ex-name" list="lib" placeholder="Exercise name" aria-label="Exercise name"><button class="primary" id="ex-go">' + e(label) + '</button></div>';
        panel.querySelector('#ex-go').addEventListener('click', () => run(() => go({ name: panel.querySelector('#ex-name').value })));
        panel.querySelector('#ex-name').focus();
      };
      el.querySelector('#add-ex').addEventListener('click', () => askName('Add', (ref) => core.addSessionExercise(ref)));
      el.querySelector('#switch-day').addEventListener('click', () => {
        panel.innerHTML = '<div class="row"><select id="day-pick" aria-label="Workout Day">' + core.getWorkoutPlan().days.map((d) => '<option value="' + e(d.id) + '"' + (d.id === s.dayId ? ' selected' : '') + '>' + e(d.name) + '</option>').join('') + '</select><button class="primary" id="day-go">Switch</button></div><div class="sub">Exercises with Sets stay; the rest of this day is replaced.</div>';
        panel.querySelector('#day-go').addEventListener('click', () => run(() => core.switchSessionDay(panel.querySelector('#day-pick').value)));
      });
      el.querySelectorAll('.card').forEach((card) => {
        const x = s.exercises[card.dataset.ex];
        const uns = card.querySelector('[data-unskip]');
        if (uns) { uns.addEventListener('click', () => run(() => core.unskipSessionExercise(x.exerciseId))); return; }
        card.querySelector('[data-swap]').addEventListener('click', () => askName('Swap', (ref) => core.swapSessionExercise(x.exerciseId, ref)));
        const sk = card.querySelector('[data-skip]');
        if (sk) sk.addEventListener('click', () => run(() => core.skipSessionExercise(x.exerciseId)));
        let w = x.prefill.weight, r = x.prefill.reps;
        const wv = card.querySelector('[data-wv]'), rv = card.querySelector('[data-rv]');
        card.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { w = Math.max(0, w + Number(b.dataset.w)); wv.textContent = w; }));
        card.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { r = Math.max(1, r + Number(b.dataset.r)); rv.textContent = r; }));
        card.querySelector('[data-log]').addEventListener('click', () => { core.logSet(x.exerciseId, w, r); openSession(); });
        const u = card.querySelector('[data-undo]');
        if (u) u.addEventListener('click', () => { core.undoLastSet(x.exerciseId); openSession(); });
      });
      el.querySelector('#finish').addEventListener('click', () => {
        if (confirm('Finish this Session? It locks and can no longer be edited.')) { const r = core.finishSession(); GymLog.ui.openSummary(r.sessionId, 'today'); }
      });
      el.querySelector('#discard').addEventListener('click', () => {
        if (confirm('Discard this Session and its Sets?')) { core.discardSession(); GymLog.ui.show('today'); }
      });
    });
  }
  GymLog.ui.openSession = openSession;

  GymLog.ui.onShow(({ core }) => {
    const b = document.getElementById('banner');
    const s = core.getActiveSession();
    const onSession = document.getElementById('title').textContent === 'Session';
    if (!s || onSession) { b.hidden = true; return; }
    const n = s.exercises.reduce((a, x) => a + x.sets.length, 0);
    b.hidden = false;
    b.textContent = s.dayName + ' in progress \u00b7 ' + n + (n === 1 ? ' Set' : ' Sets') + ' \u00b7 tap to return';
    b.onclick = openSession;
  });
})();
