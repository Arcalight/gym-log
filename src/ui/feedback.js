/* Feedback sheet: jot a note while at the gym, see saved notes, copy them all as a Markdown list.
   Notes live on the phone only (core-feedback.js); nothing here sends anything anywhere.
   GymLog.ui.openFeedback(context) opens it; GymLog.ui.feedbackButton() is the small shared entry button. */
(function () {
  const esc = GymLog.ui.esc;
  const when = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const screenName = () => {
    const el = document.getElementById('screen');
    return el.dataset.screen === 'session' ? 'Session' : document.getElementById('title').textContent || 'App';
  };

  GymLog.ui.feedbackButton = () => '<button class="btn btn-ghost btn-block mt-3" data-feedback>Feedback</button>';
  GymLog.ui.bindFeedbackButton = (root, context) => {
    const b = root.querySelector('[data-feedback]');
    if (b) b.addEventListener('click', () => GymLog.ui.openFeedback(context));
  };

  GymLog.ui.openFeedback = function (context) {
    const core = GymLog.ui.core();
    const where = context || screenName();
    const backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = '<div class="sheet" role="dialog" aria-label="Feedback"><div class="sheet-head"><h2>Feedback</h2><button class="btn btn-ghost x">Done</button></div><div class="sheet-body"></div></div>';
    document.body.appendChild(backdrop);
    const body = backdrop.querySelector('.sheet-body');
    const close = () => backdrop.remove();
    backdrop.querySelector('.x').addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) close(); });
    let draft = '', error = '', said = '', showBox = false;

    function draw() {
      const notes = core.listFeedbackNotes();
      body.innerHTML = '<div class="card"><label class="field">Your note<textarea id="fbtext" rows="4" maxlength="2000" placeholder="What would make the app better?">' + esc(draft) + '</textarea></label>' +
        '<p class="sub mt-2">Notes stay on this phone and are never sent anywhere automatically.</p>' + (error ? GymLog.ui.errorBox(error) : '') +
        '<button class="btn btn-primary btn-lg btn-block mt-3" id="fbsave">Save note</button></div>' +
        (notes.length ? '<div class="card"><h3 class="card-title">Saved notes (' + notes.length + ')</h3><div class="list">' + notes.map((n) =>
          '<div class="list-row"><span class="grow"><span class="fb-text">' + esc(n.text) + '</span><span class="sub">' + esc(when(n.createdAt)) + ', ' + esc(n.context) + '</span></span>' +
          '<button class="btn btn-ghost btn-sm" data-del="' + esc(n.id) + '" aria-label="Delete note">Delete</button></div>').join('') + '</div>' +
          '<button class="btn btn-secondary btn-block mt-3" id="fbcopy">Copy all</button><p class="sub mt-2" id="fbsaid" role="status">' + esc(said) + '</p>' +
          (showBox ? '<label class="field mt-2">Select all of this text and copy it<textarea id="fbbox" rows="6" readonly>' + esc(core.feedbackNotesMarkdown()) + '</textarea></label>' : '') + '</div>' : '');
      const ta = body.querySelector('#fbtext');
      ta.addEventListener('input', () => { draft = ta.value; });
      body.querySelector('#fbsave').addEventListener('click', () => {
        draft = ta.value;
        try { core.addFeedbackNote({ text: draft, context: where }); draft = ''; error = ''; said = ''; showBox = false; } catch (err) { error = err.message; }
        draw();
      });
      body.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { draft = ta.value; core.deleteFeedbackNote(b.dataset.del); said = ''; showBox = false; draw(); }));
      const copy = body.querySelector('#fbcopy');
      if (copy) copy.addEventListener('click', () => {
        const text = core.feedbackNotesMarkdown();
        const manual = () => { said = 'Could not copy automatically. The text is selected: touch and hold to copy it.'; showBox = true; draw(); const box = body.querySelector('#fbbox'); box.focus(); box.select(); box.setSelectionRange(0, box.value.length); };
        if (!navigator.clipboard || !navigator.clipboard.writeText) { manual(); return; }
        navigator.clipboard.writeText(text).then(() => { body.querySelector('#fbsaid').textContent = 'Copied ' + core.listFeedbackNotes().length + ' notes.'; said = ''; }, manual);
      });
    }
    draw();
    body.querySelector('#fbtext').focus();
  };
})();
