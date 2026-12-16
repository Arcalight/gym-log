/* Session screen and in-progress banner. Thin layer over the core's Session operations. */
(function () {
  const e = GymLog.ui.esc;
  const TT = GymLog.exerciseTypes;
  const fmt = (type) => (s) => TT.formatSet(type, s); // '135 x 8', '15 reps', '30 sec'
  // The input fields of each type: key = logged Set field, attr = data attribute, min/max/step per field.
  const FIELDS = {
    weight: { attr: 'w', label: 'Weight', unit: 'lb', min: 0, step: 5, whole: false },
    reps: { attr: 'r', label: 'Reps', unit: '', min: 1, step: 1, whole: true },
    seconds: { attr: 's', label: 'Seconds', unit: 'sec', min: TT.SECONDS.min, max: TT.SECONDS.max, step: TT.SECONDS.step, whole: true },
  };
  const FIELDS_OF = { weighted: ['weight', 'reps'], bodyweight: ['reps'], timed: ['seconds'] };
  // Collapsed header value: the top weight for Weighted, else the Best Set in its unit.
  const topOf = (x) => { const t = TT.typeOf(x); const b = TT.bestSetOf(t, x.sets); return t === 'weighted' ? b.weight + ' lb' : TT.formatSet(t, b); };
  const stepper = (label, unit, attr, down, up, value, what) =>
    '<div class="stepper-row"><span class="label">' + label + (unit ? '<br><small>' + unit + '</small>' : '') + '</span><div class="stepper">' +
    '<button data-' + attr + '="-' + down + '" aria-label="' + what + ' down">−</button><input class="stepper-input" data-' + attr + 'v inputmode="' + (attr === 'w' ? 'decimal' : 'numeric') + '" value="' + value + '" aria-label="' + what + '">' +
    '<button data-' + attr + '="' + up + '" aria-label="' + what + ' up">+</button></div></div>';

  // UI-only expansion state (never stored): the Exercise last logged or tapped, and whether the next render should
  // advance past it because its Sets are complete. The decision of which Exercise is current lives in the core.
  let focusId = null, advance = false, focusSession = null;
  const HT = GymLog.ui.holdTimer;

  // The area that replaces the Seconds stepper and Log Set on the Exercise whose Hold timer is active.
  const holdPanel = () => {
    const p = HT.phase();
    if (p === 'running') return '<div class="hold" data-hold="running"><div class="hold-time" data-hold-time>' + HT.clock() + '</div><button class="btn btn-secondary btn-lg btn-block" data-hold-stop>Stop</button></div>';
    const n = HT.logSeconds();
    return '<div class="hold hold-' + p + '" data-hold="' + p + '"><div class="hold-time">' + (p === 'done' ? 'Done' : 'Stopped') + '</div>' +
      '<button class="btn btn-log btn-block" data-hold-log>' + (p === 'done' ? 'Log Set (' + n + ' sec)' : 'Log elapsed (' + n + ' sec)') + '</button>' +
      '<button class="btn btn-ghost btn-block mt-2" data-hold-discard>Discard</button></div>';
  };

  // The Rest strip at the top of the Session screen (outside every Exercise). Rest never logs anything.
  const restStrip = () => {
    const p = HT.restPhase();
    if (!p) return '';
    return '<div class="card rest rest-' + p + '" data-rest="' + p + '"><span class="rest-label">Rest</span>' +
      (p === 'running' ? '<span class="rest-time" data-rest-time>' + HT.clock() + '</span><button class="btn btn-secondary" data-rest-skip>Skip</button>' :
        '<span class="rest-time">Rest over</span><button class="btn btn-secondary" data-rest-skip>Dismiss</button>') + '</div>';
  };

  function openSession() {
    GymLog.ui.openScreen('Session', (el, { core }) => {  // title is replaced by the day name below
      const s = core.getActiveSession();
      if (!s) { GymLog.ui.show('today'); return; }
      document.getElementById('title').textContent = s.dayName;
      if (focusSession !== s.id) { focusSession = s.id; focusId = null; }
      // A Hold timer only lives while its Exercise is still in this Session (not skipped, swapped away or removed).
      const hd = HT.get();
      if (hd && (hd.sessionId !== s.id || !s.exercises.some((x) => x.exerciseId === hd.exerciseId && !x.skipped))) HT.drop(true);
      const cur = core.getCurrentExerciseId({ preferredId: focusId, advanceIfDone: advance });
      focusId = cur; advance = false;
      const rec = core.getSessionSummary(s.id).recordSets;
      const lib = core.getExerciseLibrary();
      const rs = HT.rest();
      if (rs && rs.sessionId !== s.id) HT.drop(true);
      el.innerHTML = restStrip() + s.exercises.map((x, i) => x.skipped ?
        '<div class="card skipped" data-ex="' + i + '"><div class="ex-head"><span class="t-exercise">' + GymLog.ui.guideLink(x.name) + '</span><span class="badge">Skipped</span>' +
        '<button class="btn btn-ghost btn-sm" data-unskip>Undo skip</button></div></div>' :
        '<div class="card' + (x.exerciseId === cur ? '' : ' collapsed') + '" data-ex="' + i + '">' +
        '<button class="ex-toggle" aria-expanded="' + (x.exerciseId === cur) + '"><span class="t-exercise">' + e(x.name) + '</span><span class="sub">' + x.sets.length + ' of ' + x.target.sets + ' Sets' +
        (x.sets.length ? ' · top ' + topOf(x) : '') + '</span></button>' +
        '<div class="ex-open"><div class="ex-head"><span class="t-exercise">' + GymLog.ui.guideLink(x.name) + '</span>' +
        '<button class="btn btn-ghost btn-sm" data-swap>Swap</button>' + (x.sets.length ? '' : '<button class="btn btn-ghost btn-sm" data-skip>Skip</button>') + '</div>' +
        '<div class="sub">Target ' + TT.formatTarget(Object.assign({ type: x.type }, x.target)) + '</div>' +
        '<div class="sub">Last time: ' + (x.lastTime.length ? x.lastTime.map(fmt(TT.typeOf(x))).join(', ') : 'none') + '</div>' +
        '<div class="chips">' + (x.sets.map((t, k) => '<span class="chip' + (rec[x.exerciseId][k] ? ' pr' : '') + '">' + fmt(TT.typeOf(x))(t) + (rec[x.exerciseId][k] ? ' &#127942; PR' : '') + '</span>').join('') || '<span class="sub">No Sets yet</span>') +
        (x.sets.length ? '<button class="btn btn-ghost btn-sm" data-undo>Undo</button>' : '') + '</div>' +
        (HT.get() && HT.get().exerciseId === x.exerciseId ? holdPanel() :
          FIELDS_OF[TT.typeOf(x)].map((k) => stepper(FIELDS[k].label.replace('Seconds', 'Time'), FIELDS[k].unit, FIELDS[k].attr, FIELDS[k].step, FIELDS[k].step, x.prefill[k], FIELDS[k].label)).join('') +
          (TT.typeOf(x) === 'timed' ? '<button class="btn btn-primary btn-lg btn-block mt-3" data-hold-start' + (HT.get() ? ' disabled' : '') + '>Start timer</button>' +
            (HT.get() ? '<div class="sub mt-2">Another timer is running.</div>' : '') : '') +
          '<button class="btn btn-log btn-block mt-4" data-log>Log Set</button>') + '</div></div>').join('') +
        '<div class="actions"><button class="btn btn-secondary" id="add-ex">+ Add exercise</button><button class="btn btn-secondary" id="switch-day">Switch day</button><button class="btn btn-secondary" id="adjust">Adjust with Claude</button></div>' +
        '<div id="change-panel"></div><datalist id="lib">' + lib.map((l) => '<option value="' + e(l.name) + '">').join('') + '</datalist>' +
        '<button class="btn btn-primary btn-lg btn-block mt-4" id="finish">Finish Session</button><button class="btn btn-danger btn-block mt-3" id="discard">Discard Session</button>' + GymLog.ui.feedbackButton();
      GymLog.ui.bindFeedbackButton(el, 'Session');
      const rk = el.querySelector('[data-rest-skip]');
      if (rk) rk.addEventListener('click', () => HT.dismissRest());
      // After a Set is logged (any Exercise type): start the Rest timer if the setting is on. Starting restarts a running one.
      const afterLog = () => { const r = core.getRestTimer(); if (r.enabled) HT.startRest(s.id, r.seconds); };
      const run = (fn) => { try { fn(); openSession(); } catch (err) { showError(err.message); } };
      const panel = el.querySelector('#change-panel');
      const showError = (m) => { panel.insertAdjacentHTML('afterbegin', GymLog.ui.errorBox(m)); };
      const askName = (label, go) => {
        panel.innerHTML = '<div class="card mt-3"><div class="row tight"><input class="input" id="ex-name" list="lib" placeholder="Exercise name" aria-label="Exercise name"><button class="btn btn-primary" id="ex-go">' + e(label) + '</button></div></div>';
        panel.querySelector('#ex-go').addEventListener('click', () => run(() => go({ name: panel.querySelector('#ex-name').value })));
        panel.querySelector('#ex-name').focus();
      };
      el.querySelector('#add-ex').addEventListener('click', () => askName('Add', (ref) => core.addSessionExercise(ref)));
      el.querySelector('#adjust').addEventListener('click', () => GymLog.ui.openAdjust({}));
      el.querySelector('#switch-day').addEventListener('click', () => {
        panel.innerHTML = '<div class="card mt-3"><div class="row"><select class="input" id="day-pick" aria-label="Workout Day">' + core.getWorkoutPlan().days.map((d) => '<option value="' + e(d.id) + '"' + (d.id === s.dayId ? ' selected' : '') + '>' + e(d.name) + '</option>').join('') + '</select><button class="btn btn-primary" id="day-go">Switch</button></div><div class="sub mt-2">Exercises with Sets stay; the rest of this day is replaced.</div></div>';
        panel.querySelector('#day-go').addEventListener('click', () => run(() => core.switchSessionDay(panel.querySelector('#day-pick').value)));
      });
      el.querySelectorAll('.card[data-ex]').forEach((card) => {
        const x = s.exercises[card.dataset.ex];
        const uns = card.querySelector('[data-unskip]');
        if (uns) { uns.addEventListener('click', () => run(() => core.unskipSessionExercise(x.exerciseId))); return; }
        const toggle = card.querySelector('.ex-toggle');
        // The Exercise being edited mid-entry (focused field, or a weight/reps/seconds typed or stepped but not yet logged) is never force-closed.
        const keys = FIELDS_OF[TT.typeOf(x)];
        const input = (k) => card.querySelector('[data-' + FIELDS[k].attr + 'v]');
        const holding = !!HT.get() && HT.get().exerciseId === x.exerciseId;
        card.isEditing = () => !card.classList.contains('collapsed') && (holding || card.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' ||
          keys.some((k) => Number(input(k).value) !== x.prefill[k]));
        toggle.addEventListener('click', () => {
          el.querySelectorAll('.card[data-ex]').forEach((c) => {
            if (c !== card && c.isEditing && !c.classList.contains('collapsed') && !c.isEditing()) { c.classList.add('collapsed'); c.querySelector('.ex-toggle').setAttribute('aria-expanded', 'false'); }
          });
          card.classList.remove('collapsed'); toggle.setAttribute('aria-expanded', 'true');
          focusId = x.exerciseId;
          card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
        card.querySelector('[data-swap]').addEventListener('click', () => askName('Swap', (ref) => core.swapSessionExercise(x.exerciseId, ref)));
        const sk = card.querySelector('[data-skip]');
        if (sk) sk.addEventListener('click', () => run(() => core.skipSessionExercise(x.exerciseId)));
        const u = card.querySelector('[data-undo]');
        if (u) u.addEventListener('click', () => { core.undoLastSet(x.exerciseId); focusId = x.exerciseId; openSession(); });
        if (holding) {
          // Logging a held Set goes through the same logSet and advance/collapse as a typed one; it never happens automatically.
          const stop = card.querySelector('[data-hold-stop]'), lg = card.querySelector('[data-hold-log]'), ds = card.querySelector('[data-hold-discard]');
          if (stop) stop.addEventListener('click', () => HT.stop());
          if (ds) ds.addEventListener('click', () => HT.drop());
          if (lg) lg.addEventListener('click', () => {
            const n = HT.logSeconds();
            HT.drop(true);
            core.logSet(x.exerciseId, { seconds: n }); afterLog(); focusId = x.exerciseId; advance = true; openSession();
          });
          return;
        }
        const val = {};
        keys.forEach((k) => { val[k] = x.prefill[k]; });
        // Typed value: accepted only if a number within min..max (whole where needed); otherwise revert to the previous value.
        const typed = (k, inp) => { const f = FIELDS[k], n = inp.value.trim() === '' ? NaN : Number(inp.value); return Number.isFinite(n) && n >= f.min && (f.max === undefined || n <= f.max) && (!f.whole || Number.isInteger(n)) ? n : val[k]; };
        const commit = () => keys.forEach((k) => { val[k] = typed(k, input(k)); input(k).value = val[k]; });
        keys.forEach((k) => {
          const f = FIELDS[k];
          input(k).addEventListener('change', commit);
          card.querySelectorAll('[data-' + f.attr + ']').forEach((b) => b.addEventListener('click', () => {
            commit();
            val[k] = k === 'seconds' ? TT.stepSeconds(val[k], Number(b.dataset[f.attr])) : Math.min(f.max === undefined ? Infinity : f.max, Math.max(f.min, val[k] + Number(b.dataset[f.attr]))); input(k).value = val[k];
          }));
        });
        card.querySelector('[data-log]').addEventListener('click', () => { commit(); core.logSet(x.exerciseId, Object.assign({}, val)); afterLog(); focusId = x.exerciseId; advance = true; openSession(); });
        const hs = card.querySelector('[data-hold-start]');
        if (hs) hs.addEventListener('click', () => { commit(); HT.start(x.exerciseId, s.id, val.seconds); });
      });
      el.querySelector('#finish').addEventListener('click', () => {
        if (confirm('Finish this Session? It locks and can no longer be edited.')) { HT.drop(true); const r = core.finishSession(); GymLog.ui.openSummary(r.sessionId, 'today'); }
      });
      el.querySelector('#discard').addEventListener('click', () => {
        if (confirm('Discard this Session and its Sets?')) { HT.drop(true); core.discardSession(); GymLog.ui.show('today'); }
      });
    }, { tab: 'today', name: 'session' });
  }
  GymLog.ui.openSession = openSession;

  // Banner above the tab bar. While a Hold timer or Rest is active it also shows the remaining time (or "Timer done" / "Rest over").
  function renderBanner() {
    const core = GymLog.ui.core();
    const b = document.getElementById('banner');
    const s = core.getActiveSession();
    if (!s) HT.drop(true);
    const onSession = document.getElementById('screen').dataset.screen === 'session';
    if (!s || onSession) { b.hidden = true; return; }
    const n = s.exercises.reduce((a, x) => a + x.sets.length, 0);
    const hd = HT.get(), p = HT.phase();
    const hx = hd && s.exercises.find((x) => x.exerciseId === hd.exerciseId);
    const rp = HT.restPhase();
    const sub = rp === 'running' ? 'Rest <span data-banner-time>' + HT.clock() + '</span>' : rp === 'done' ? 'Rest over' : hx && p === 'running' ? e(hx.name) + ' <span data-banner-time>' + HT.clock() + '</span>' : hx && p === 'done' ? 'Timer done' : n + (n === 1 ? ' Set' : ' Sets') + ' logged';
    b.hidden = false;
    b.innerHTML = '<span class="dot"></span><span class="banner-main"><b>' + e(s.dayName) + ' in progress</b><span>' + sub + '</span></span><span class="banner-go">Return</span>';
    b.onclick = () => { if (hd) focusId = hd.exerciseId; openSession(); };
  }
  GymLog.ui.onShow(renderBanner);

  // Hold timer changes: update the numbers in place each tick; re-render when the timer starts, finishes, stops or is dropped.
  HT.onChange((kind) => {
    const onSession = document.getElementById('screen').dataset.screen === 'session';
    if (kind === 'tick') {
      const t = document.querySelector('[data-hold-time], [data-rest-time]'), bt = document.querySelector('[data-banner-time]');
      if (t) t.textContent = HT.clock();
      if (bt) bt.textContent = HT.clock();
    } else if (onSession) openSession();
    else renderBanner();
  });
})();
