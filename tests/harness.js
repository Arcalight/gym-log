/* Tiny browser test harness. Tests register with test(name, fn); fn may be async.
   Results are written into the DOM and summarised in document.title as
   "PASS n/n" or "FAIL k/n" so headless Chrome --dump-dom output is readable. */
(function () {
  const tests = [];
  window.test = (name, fn) => tests.push({ name, fn });
  window.assertEqual = (actual, expected, msg) => {
    const a = JSON.stringify(actual), e = JSON.stringify(expected);
    if (a !== e) throw new Error((msg ? msg + ': ' : '') + 'expected ' + e + ' but got ' + a);
  };
  window.assertTrue = (cond, msg) => { if (!cond) throw new Error(msg || 'expected true'); };

  window.addEventListener('load', async () => {
    const out = document.getElementById('results');
    let failed = 0;
    for (const t of tests) {
      const li = document.createElement('li');
      try { await t.fn(); li.textContent = 'PASS ' + t.name; }
      catch (e) { failed++; li.textContent = 'FAIL ' + t.name + ' :: ' + e.message; }
      out.appendChild(li);
    }
    const n = tests.length;
    document.title = (failed || n === 0 ? 'FAIL ' + (n - failed) : 'PASS ' + n) + '/' + n;
  });
})();
