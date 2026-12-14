/* Session screen and in-progress banner. Thin layer over the core's Session operations. */
(function () {
  const e = GymLog.ui.esc;
  const fmt = (s) => s.weight + '×' + s.reps;
  const stepper = (label, unit, attr, down, up, value, what) =>
    '<div class="stepper-row"><span class="label">' + label + (unit ? '<br><small>' + unit + '</small>' : '') + '</span><div class="stepper">' +
    '<button data-' + attr + '="-' + down + '" aria-label="' + what + ' down">−</button><output data-' + attr + 'v>' + value + '</output>' +
    '<button data-' + attr + '="' + up + '" aria-label="' + what + ' up">+</button></div></div>';

  function openSession() {
    GymLog.ui.openScreen('Session', (el, { core }) => {
      const s = core.getActiveSession();
      if (!s) { GymLog.ui.show('today'); return; }
      const rec = core.getSessionSummary(s.id).recordSets;
      const lib = core.getExerciseLibrary();
      el.innerHTML = '<div class="sub screen-sub">' + e(s.dayName) + '</div>' + s.exercises.map((x, i) => x.skipped ?
        '<div class="card skipped" data-ex="' + i + '"><div class="ex-head"><span class="t-exercise">' + e(x.name) + '</span><span class="badge">Skipped</span>' +
        '<button class="btn btn-ghost btn-sm" data-unskip>Undo skip</button></div></div>' :
        '<div class="card" data-ex="' + i + '"><div class="ex-head"><span class="t-exercise">' + e(x.name) + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-swap>Swap</button>' + (x.sets.length ? '' : '<button class="btn btn-ghost btn-sm" data-skip>Skip</button>') + '</div>' +
        '<div class="sub">Target ' + x.target.sets + ' × ' + x.target.reps + ' at ' + x.target.weight + ' lb</div>' +
        '<div class="sub">Last time: ' + (x.lastTime.length ? x.lastTime.map(fmt).join(', ') : 'none') + '</div>' +
        '<div class="chips">' + (x.sets.map((t, k) => '<span class="chip' + (rec[x.exerciseId][k] ? ' pr' : '') + '">' + fmt(t) + (rec[x.exerciseId][k] ? ' &#127942; PR' : '') + '</span>').join('') || '<span class="sub">No Sets yet</span>') +
        (x.sets.length ? '<button class="btn btn-ghost btn-sm" data-undo>Undo</button>' : '') + '</div>' +
        stepper('Weight', 'lb', 'w', 5, 5, x.prefill.weight, 'Weight') + stepper('Reps', '', 'r', 1, 1, x.prefill.reps, 'Reps') +
        '<button class="btn btn-log btn-block mt-4" data-log>Log Set</button></div>').join('') +
        '<div class="actions"><button class="btn btn-secondary" id="add-ex">+ Add exercise</button><button class="btn btn-secondary" id="switch-day">Switch day</button></div>' +
        '<div id="change-panel"></div><datalist id="lib">' + lib.map((l) => '<option value="' + e(l.name) + '">').join('') + '</datalist>' +
        '<button class="btn btn-primary btn-lg btn-block mt-4" id="finish">Finish Session</button><button class="btn btn-danger btn-block mt-3" id="discard">Discard Session</button>';
      const run = (fn) => { try { fn(); openSession(); } catch (err) { showError(err.message); } };
      const panel = el.querySelector('#change-panel');
      const showError = (m) => { panel.insertAdjacentHTML('afterbegin', '<div class="inline-error" role="alert">' + e(m) + '</div>'); };
      const askName = (label, go) => {
        panel.innerHTML = '<div class="card mt-3"><div class="row tight"><input class="input" id="ex-name" list="lib" placeholder="Exercise name" aria-label="Exercise name"><button class="btn btn-primary" id="ex-go">' + e(label) + '</button></div></div>';
        panel.querySelector('#ex-go').addEventListener('click', () => run(() => go({ name: panel.querySelector('#ex-name').value })));
        panel.querySelector('#ex-name').focus();
      };
      el.querySelector('#add-ex').addEventListener('click', () => askName('Add', (ref) => core.addSessionExercise(ref)));
      el.querySelector('#switch-day').addEventListener('click', () => {
        panel.innerHTML = '<div class="card mt-3"><div class="row"><select class="input" id="day-pick" aria-label="Workout Day">' + core.getWorkoutPlan().days.map((d) => '<option value="' + e(d.id) + '"' + (d.id === s.dayId ? ' selected' : '') + '>' + e(d.name) + '</option>').join('') + '</select><button class="btn btn-primary" id="day-go">Switch</button></div><div class="sub mt-2">Exercises with Sets stay; the rest of this day is replaced.</div></div>';
        panel.querySelector('#day-go').addEventListener('click', () => run(() => core.switchSessionDay(panel.querySelector('#day-pick').value)));
      });
      el.querySelectorAll('.card[data-ex]').forEach((card) => {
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
    b.innerHTML = '<span class="dot"></span><span class="banner-main"><b>' + e(s.dayName) + ' in progress</b><span>' + n + (n === 1 ? ' Set' : ' Sets') + ' logged</span></span><span class="banner-go">Return</span>';
    b.onclick = openSession;
  });
})();
