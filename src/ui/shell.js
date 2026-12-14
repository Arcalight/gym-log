/* UI shell: tab registry and tab bar. Thin layer over the core; no domain rules here.
   Each tab file calls GymLog.ui.registerTab({ id, label, icon, title, render(el, ctx) }). */
window.GymLog = window.GymLog || {};
GymLog.ui = (function () {
  const tabs = [];
  let ctx = null, current = null;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function show(id) {
    current = tabs.find((t) => t.id === id) || tabs[0];
    document.getElementById('title').textContent = current.title;
    const el = document.getElementById('screen');
    el.innerHTML = '';
    current.render(el, ctx);
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === current.id));
  }

  return {
    esc,
    core: () => ctx.core,
    registerTab: (tab) => tabs.push(tab),
    start(context) {
      ctx = context;
      const bar = document.getElementById('tabs');
      tabs.forEach((t) => {
        const b = document.createElement('button');
        b.dataset.tab = t.id;
        b.innerHTML = '<i>' + t.icon + '</i>' + esc(t.label);
        b.addEventListener('click', () => show(t.id));
        bar.appendChild(b);
      });
      show(tabs[0].id);
    },
    show,
  };
})();
