/* Exercise Guide sheet. GymLog.ui.openExerciseGuide(name) opens it for any Exercise name (the Adjust preview can call it too);
   GymLog.ui.guideLink(name) returns the tappable-name markup every screen uses. All rules live in core-guides.js; this file only draws:
   the guide (built-in or kept), or "Claude is working", or an inline error. The Watch a video / See photos buttons are always there. */
(function () {
  const esc = GymLog.ui.esc;

  GymLog.ui.guideLink = (name) => '<button class="guide-link" data-guide="' + esc(name) + '" aria-label="How to do ' + esc(name) + '">' + esc(name) + '</button>';

  GymLog.ui.openExerciseGuide = function (name) {
    const core = GymLog.ui.core();
    const backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = '<div class="sheet" role="dialog" aria-label="How to do ' + esc(name) + '"><div class="sheet-head"><h2>' + esc(name) + '</h2>' +
      '<button class="btn btn-ghost x">Done</button></div><div class="sheet-body"></div></div>';
    document.body.appendChild(backdrop);
    const body = backdrop.querySelector('.sheet-body');
    const close = () => { gone = true; backdrop.remove(); };
    let gone = false;
    backdrop.querySelector('.x').addEventListener('click', close);
    backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) close(); });

    const links = () => {
      const l = core.getExerciseGuideLinks(name);
      return '<div class="actions guide-links"><a class="btn btn-secondary" href="' + esc(l.video) + '" target="_blank" rel="noopener noreferrer">Watch a video</a>' +
        '<a class="btn btn-secondary" href="' + esc(l.photos) + '" target="_blank" rel="noopener noreferrer">See photos</a></div>';
    };
    const section = (title, inner) => '<div class="card"><h3 class="card-title">' + title + '</h3>' + inner + '</div>';
    const list = (items, tag) => '<' + tag + ' class="guide-list">' + items.map((t) => '<li>' + esc(t) + '</li>').join('') + '</' + tag + '>';

    function drawGuide(g) {
      body.innerHTML = links() +
        section('What it looks like', '<p>' + esc(g.equipment) + '</p>') + section('Set up', '<p>' + esc(g.setup) + '</p>') +
        section('Steps', list(g.steps, 'ol')) + section('Common mistakes', list(g.mistakes, 'ul')) + section('An easier option', '<p>' + esc(g.easier) + '</p>') +
        '<p class="sub guide-note">Written by Claude. General guidance, not medical advice. Stop if something hurts.</p>';
    }
    function drawWorking() {
      body.innerHTML = links() + '<div class="spinner-block" role="status"><div class="spinner"></div><div>Claude is working on this guide...</div><div class="sub">This can take a few seconds.</div><div class="sub">' + esc(GymLog.guidePrompts.disclosure) + '</div></div>';
    }
    function drawError(r) {
      body.innerHTML = GymLog.ui.errorBox(r.message) + links() +
        '<div class="actions"><button class="btn btn-primary" id="gretry">Try again</button></div>';
      body.querySelector('#gretry').addEventListener('click', load);
    }
    async function load() {
      const have = core.getExerciseGuide(name);
      if (have) { drawGuide(have); return; }
      drawWorking();
      const r = await core.fetchExerciseGuide(name);
      if (gone) return;
      if (r.status === 'ok') drawGuide(r.guide); else drawError(r);
    }
    load();
  };

  // Any element with data-guide="Exercise name" opens that Exercise's guide.
  document.addEventListener('click', (ev) => {
    const t = ev.target.closest && ev.target.closest('[data-guide]');
    if (t) GymLog.ui.openExerciseGuide(t.dataset.guide);
  });
})();
