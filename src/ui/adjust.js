/* "Adjust with Claude": a bottom sheet opened from Today (the up-next day) and from the active Session screen.
   All rules live in the core (core-adjust.js); this file only shows steps: request (chips, note, what will be sent) ->
   working -> preview (what changed, the proposed day, Use for today only / Make permanent / Cancel) or an inline error. */
GymLog.ui.openAdjust = function (opts) {
  const core = GymLog.ui.core();
  const esc = GymLog.ui.esc;
  // Exercise names open their Exercise Guide (ticket #13), so an unfamiliar suggestion can be checked before accepting.
  const nameLink = (name) => (GymLog.ui.guideLink ? GymLog.ui.guideLink(name) : esc(name));
  const dayId = opts && opts.dayId;
  const quickOptions = GymLog.assistantPromptsAdjust.quick;
  let step = 'request', chosen = [], note = '', error = null, result = null, run = 0;

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.innerHTML = '<div class="sheet" role="dialog" aria-label="Adjust with Claude"><div class="sheet-head"><h2>Adjust with Claude</h2><button class="btn btn-ghost x">Cancel</button></div><div class="sheet-body" id="adbody"></div></div>';
  document.body.appendChild(backdrop);
  const body = backdrop.querySelector('#adbody');
  const go = (s) => { step = s; draw(); };
  const close = () => { run++; core.cancelAdjustment(); backdrop.remove(); };
  backdrop.querySelector('.x').addEventListener('click', close);
  const on = (sel, ev, fn) => { const n = body.querySelector(sel); if (n) n.addEventListener(ev, fn); };
  const errorBox = () => (error ? GymLog.ui.errorBox(error.message) : '');
  const target = (t) => t.sets + ' x ' + t.reps + (t.weight ? ' at ' + t.weight + ' lb' : ' bodyweight');

  function drawRequest() {
    const sent = core.getAdjustRequestPreview({ dayId, quick: chosen, note });
    body.innerHTML = errorBox() +
      '<p class="sub">' + (sent.inSession ? 'Change the rest of ' : 'Change ') + esc(sent.dayName) + (sent.inSession ? '. Exercises you have already logged stay.' : '.') + '</p>' +
      '<div class="chips">' + quickOptions.map((q) => '<button class="chip ' + (chosen.indexOf(q.id) >= 0 ? 'good' : 'muted') + '" data-q="' + q.id + '" aria-pressed="' + (chosen.indexOf(q.id) >= 0) + '">' + esc(q.label) + '</button>').join('') + '</div>' +
      '<label class="field">Or tell Claude what you need<textarea id="adnote" rows="2" placeholder="e.g. only 30 minutes, no barbell">' + esc(note) + '</textarea></label>' +
      '<div class="section-label">What will be sent to Claude</div>' +
      '<div class="card"><pre class="sent-text" id="adsent">' + esc(sent.text) + '</pre>' +
      '<p class="sub mt-2">The Workout Day and your Profile' + (sent.includesRecentResults ? ', plus the Best Set of each Exercise from your recent Sessions' : '; no Session results yet, so none are sent') +
      '. Sent to Anthropic with your API key, and nowhere else. Weights are suggestions.</p></div>' +
      '<div class="actions"><button class="btn btn-primary btn-lg" id="adsend">Ask Claude</button></div>';
    const refresh = () => { body.querySelector('#adsent').textContent = core.getAdjustRequestPreview({ dayId, quick: chosen, note }).text; };
    body.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.q, i = chosen.indexOf(id);
      if (i >= 0) chosen.splice(i, 1); else chosen.push(id);
      draw();
    }));
    on('#adnote', 'input', (e) => { note = e.target.value; refresh(); });
    on('#adsend', 'click', send);
  }

  async function send() {
    const mine = ++run;
    error = null;
    go('working');
    const r = await core.proposeAdjustment({ dayId, quick: chosen, note });
    if (mine !== run) return;           // cancelled while waiting
    if (r.status === 'ok') { result = r; go('preview'); return; }
    error = r;
    go('error');
  }

  function drawWorking() {
    body.innerHTML = '<div class="spinner-block" role="status"><div class="spinner"></div><div>Claude is adjusting your Workout Day...</div><div class="sub">This can take a minute.</div></div>';
  }

  function drawError() {
    const settings = error && (error.kind === 'auth' || error.kind === 'no-key');
    body.innerHTML = errorBox() +
      '<div class="actions">' + (settings ? '<button class="btn btn-primary" id="adsettings">Open Settings</button>' : '<button class="btn btn-primary" id="adretry">Try again</button>') + '<button class="btn btn-ghost" id="adcancel">Cancel</button></div>';
    on('#adretry', 'click', () => { error = null; go('request'); });
    on('#adsettings', 'click', () => { close(); GymLog.ui.openProfile(); });
    on('#adcancel', 'click', close);
  }

  function drawPreview() {
    const c = result.changes, p = result.proposal;
    const rows = c.removed.map((x) => '<div class="list-row"><span class="grow">' + esc(x.name) + '</span><span class="badge">Removed</span></div>')
      .concat(c.added.map((x) => '<div class="list-row"><span class="grow">' + nameLink(x.name) + '</span><span class="badge">Added</span></div>'))
      .concat(c.changed.map((x) => '<div class="list-row"><span class="grow">' + nameLink(x.name) + '</span><span class="val">' + target(x.from) + ' &rarr; <b>' + target(x.to) + '</b></span></div>'));
    body.innerHTML = errorBox() +
      '<p class="sub">Here is what Claude would change in ' + esc(p.name) + '. Weights are suggestions; you can edit them as you go. Nothing changes until you choose.</p>' +
      '<div class="section-label">What changed</div><div class="card"><div class="list">' + (rows.join('') || '<div class="sub">No changes.</div>') + '</div></div>' +
      '<div class="section-label">The proposed day</div><div class="card"><div class="list">' +
      p.exercises.map((x) => '<div class="list-row"><span class="grow">' + nameLink(x.name) + '</span><span class="val"><b>' + target(x) + '</b></span></div>').join('') + '</div></div>' +
      '<button class="btn btn-primary btn-lg btn-block mt-3" id="adtoday">Use for today only</button>' +
      '<button class="btn btn-secondary btn-block mt-3" id="adperm">Make permanent</button>' +
      '<button class="btn btn-ghost btn-block mt-3" id="adcancel">Cancel</button>' +
      '<p class="sub mt-3">Make permanent updates ' + esc(p.name) + ' in your plan; the earlier version is kept.</p>';
    const apply = (mode) => {
      try { core.applyAdjustment({ mode }); } catch (e) { error = { message: e.message }; draw(); return; }
      run++;
      backdrop.remove();
      if (core.getActiveSession()) GymLog.ui.openSession(); else GymLog.ui.show('today');
    };
    on('#adtoday', 'click', () => apply('today'));
    on('#adperm', 'click', () => apply('permanent'));
    on('#adcancel', 'click', close);
  }

  function draw() {
    ({ request: drawRequest, working: drawWorking, error: drawError, preview: drawPreview })[step]();
    body.scrollTop = 0;
  }
  draw();
};

// Undo card shown on Today and the Plan tab after "Make permanent": the card's HTML ('' when there is nothing to undo) and its one-tap handler.
// onDone(result) runs after the tap; result.ok is false (with a message) if the Workout Day was changed in the meantime.
GymLog.ui.adjustUndoCard = (core) => core.canUndoLastAdjustment()
  ? '<div class="card"><div class="card-title">Claude changed a Workout Day</div><p class="sub">Not what you wanted? Undo puts the earlier version back.</p><div class="actions"><button class="btn btn-secondary" id="undoadjust">Undo</button></div></div>' : '';
GymLog.ui.bindAdjustUndo = (el, core, onDone) => {
  const b = el.querySelector('#undoadjust');
  if (b) b.addEventListener('click', () => onDone(core.undoLastAdjustment()));
};
