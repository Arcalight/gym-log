/* UI shell: tab registry and tab bar. Thin layer over the core; no domain rules here.
   Each tab file calls GymLog.ui.registerTab({ id, label, icon, title, render(el, ctx) }). */
window.GymLog = window.GymLog || {};
GymLog.ui = (function () {
  const tabs = [];
  let ctx = null, current = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // A Personal Record (or Best Set) value in the unit of its Exercise type: '135 lb', '20 reps', '45 sec'.
  const recordText = (r) => { const t = GymLog.exerciseTypes.typeOf(r); return t === 'timed' ? r.seconds + ' sec' : t === 'bodyweight' ? r.reps + (r.reps === 1 ? ' rep' : ' reps') : r.weight + ' lb'; };
  const fmtDuration = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : m + ' min'; };

  // The one inline error box (role=alert). Every screen and sheet uses this; the message is escaped here.
  const errorBox = (message, extraClass) => '<div class="inline-error' + (extraClass ? ' ' + extraClass : '') + '" role="alert">' + esc(message) + '</div>';

  // Line icons (24px grid, 2px round stroke, currentColor). Tabs pass one of these as their `icon`.
  const svg = (inner) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  const icons = {
    today: svg('<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'),
    plan: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".6"/><circle cx="4.5" cy="12" r=".6"/><circle cx="4.5" cy="18" r=".6"/>'),
    calendar: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    history: svg('<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>'),
    person: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  };
  document.getElementById('me').innerHTML = icons.person;

  const hooks = []; // called after every screen change (e.g. the in-progress banner)
  const runHooks = () => hooks.forEach((h) => h(ctx));

  // A full screen that is not a tab (e.g. the Session). Tabs stay available; none is highlighted.
  function openScreen(title, render, opts) {
    opts = opts || {};
    document.getElementById('title').textContent = title;
    const el = document.getElementById('screen');
    el.innerHTML = '';
    el.dataset.screen = opts.name || '';
    render(el, ctx);
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === opts.tab));
    runHooks();
  }

  function show(id) {
    current = tabs.find((t) => t.id === id) || tabs[0];
    document.getElementById('title').textContent = current.title;
    const el = document.getElementById('screen');
    el.innerHTML = '';
    el.dataset.screen = '';
    current.render(el, ctx);
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === current.id));
    runHooks();
  }

  return {
    core: () => ctx.core,
    esc, errorBox, openScreen, icons, fmtDuration, recordText,
    onShow: (h) => hooks.push(h),
    registerTab: (tab) => tabs.push(tab),
    start(context) {
      ctx = context;
      const bar = document.getElementById('tabs');
      tabs.forEach((t) => {
        const b = document.createElement('button');
        b.dataset.tab = t.id;
        b.innerHTML = t.icon + '<span>' + esc(t.label) + '</span>';
        b.addEventListener('click', () => show(t.id));
        bar.appendChild(b);
      });
      show(tabs[0].id);
    },
    show,
  };
})();
