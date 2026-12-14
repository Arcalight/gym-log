/* "Build my plan with Claude": a full-screen sheet opened from the Plan tab. All rules live in the core
   (core-assistant.js); this file only shows steps: key -> what will be sent -> working -> preview (Accept / Regenerate / Cancel),
   or an inline error. The person always sees the exact message before it is sent, and the key is never shown. */
GymLog.ui.openPlanBuilder = function (opts) {
  const core = GymLog.ui.core();
  const esc = GymLog.ui.esc;
  const namesIn = (plan) => [].concat(...plan.days.map((d) => d.exercises.map((x) => x.name))); // background guides after Accept; failures are silent
  const onDone = (opts && opts.onDone) || function () {};
  let step = core.getApiKey() ? 'review' : 'key';
  let note = '', feedback = '', error = null, run = 0;

  const sheet = document.createElement('div');
  sheet.className = 'sheet sheet-full';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Build my plan with Claude');
  sheet.innerHTML = '<div class="sheet-head"><h2>Build my plan</h2><button class="btn btn-ghost x">Cancel</button></div><div class="sheet-body" id="pbbody"></div>';
  document.body.appendChild(sheet);
  const body = sheet.querySelector('#pbbody');
  const go = (s) => { step = s; draw(); };
  const close = () => { run++; core.cancelPendingPlan(); sheet.remove(); onDone(); };
  sheet.querySelector('.x').addEventListener('click', close);
  const on = (sel, ev, fn) => { const n = body.querySelector(sel); if (n) n.addEventListener(ev, fn); };
  const errorBox = () => (error ? '<div class="inline-error" role="alert">' + esc(error.message) + '</div>' : '');

  function drawKey() {
    body.innerHTML = errorBox() +
      '<div class="card"><h3 class="card-title">Your Anthropic API key</h3>' +
      '<p class="sub">Claude builds the plan using your own API key. It is stored only on this phone and sent only to Anthropic.</p>' +
      '<label class="field">API key<input id="pbkey" type="password" autocomplete="off" placeholder="Paste your key"></label>' +
      '<div class="actions"><button class="btn btn-primary" id="pbsavekey">Save key</button></div></div>';
    on('#pbsavekey', 'click', () => {
      const input = body.querySelector('#pbkey');
      if (!input.value.trim()) return;
      core.setApiKey(input.value);
      input.value = '';
      error = null;
      go('review');
    });
  }

  function drawReview() {
    const sent = core.getPlanRequestPreview({ note, feedback });
    body.innerHTML = errorBox() +
      '<div class="card"><h3 class="card-title">Anything Claude should know?</h3>' +
      '<label class="field">Optional note<textarea id="pbnote" rows="2" placeholder="e.g. I like machines, no running">' + esc(note) + '</textarea></label>' +
      (feedback ? '<label class="field">Feedback on the last plan<textarea id="pbfeedback" rows="2">' + esc(feedback) + '</textarea></label>' : '') + '</div>' +
      '<div class="section-label">What will be sent to Claude</div>' +
      '<div class="card"><pre class="sent-text" id="pbsent">' + esc(sent.text) + '</pre>' +
      '<p class="sub mt-2">' + (sent.includesRecentResults ? 'Includes a summary of your recent results.' : 'No workout results yet, so none are sent.') +
      ' Sent to Anthropic with your API key, and nowhere else. Weights in the plan are suggestions.</p></div>' +
      '<div class="actions"><button class="btn btn-primary btn-lg" id="pbsend">Send to Claude</button></div>' +
      '<div class="actions"><button class="btn btn-ghost" id="pbkeychange">Change API key</button></div>';
    const refresh = () => { body.querySelector('#pbsent').textContent = core.getPlanRequestPreview({ note, feedback }).text; };
    on('#pbnote', 'input', (e) => { note = e.target.value; refresh(); });
    on('#pbfeedback', 'input', (e) => { feedback = e.target.value; refresh(); });
    on('#pbsend', 'click', send);
    on('#pbkeychange', 'click', () => { error = null; go('key'); });
  }

  async function send() {
    const mine = ++run;
    error = null;
    go('working');
    const r = await core.proposePlan({ note, feedback });
    if (mine !== run) return;           // cancelled while waiting
    if (r.status === 'ok') { go('preview'); return; }
    error = r;
    go(r.kind === 'no-key' ? 'key' : core.getPendingPlan() ? 'preview' : 'error');
  }

  function drawWorking() {
    body.innerHTML = '<div class="spinner-block" role="status"><div class="spinner"></div><div>Claude is working on your plan...</div><div class="sub">This can take a minute.</div></div>';
  }

  function drawError() {
    const key = error && (error.kind === 'auth');
    body.innerHTML = errorBox() +
      '<div class="actions">' + (key ? '<button class="btn btn-primary" id="pbkeychange">Check API key</button>' : '<button class="btn btn-primary" id="pbretry">Try again</button>') + '</div>';
    on('#pbretry', 'click', () => { error = null; go('review'); });
    on('#pbkeychange', 'click', () => { error = null; go('key'); });
  }

  function drawPreview() {
    const plan = core.getPendingPlan();
    body.innerHTML = errorBox() +
      '<p class="sub">Here is the plan Claude proposes. Weights are suggested starting points in pounds; adjust them as you go. Nothing changes until you accept.</p>' +
      plan.days.map((d) => '<div class="card"><div class="t-exercise">' + esc(d.name) + '</div>' +
        d.exercises.map((x) => '<div class="list-row"><span>' + GymLog.ui.guideLink(x.name) + '</span><span class="val"><b>' + x.sets + ' x ' + x.reps + '</b>' + (x.weight ? ' at ' + x.weight + ' lb' : ' bodyweight') + '</span></div>').join('') + '</div>').join('') +
      '<div class="actions"><button class="btn btn-primary btn-lg" id="pbaccept">Accept plan</button></div>' +
      '<div class="card mt-4"><h3 class="card-title">Not quite right?</h3><label class="field">Feedback for Claude<textarea id="pbfb" rows="2" placeholder="e.g. Fewer exercises, no squats">' + esc(feedback) + '</textarea></label>' +
      '<div class="actions"><button class="btn btn-secondary" id="pbregen">Regenerate</button><button class="btn btn-ghost" id="pbcancel">Cancel</button></div></div>';
    on('#pbfb', 'input', (e) => { feedback = e.target.value; });
    on('#pbaccept', 'click', () => { core.acceptPendingPlan(); core.requestMissingGuides(namesIn(core.getWorkoutPlan())); run++; sheet.remove(); onDone(); });
    on('#pbregen', 'click', () => { error = null; go('review'); });
    on('#pbcancel', 'click', close);
  }

  function draw() {
    ({ key: drawKey, review: drawReview, working: drawWorking, error: drawError, preview: drawPreview })[step]();
    body.scrollTop = 0;
  }
  draw();
};
