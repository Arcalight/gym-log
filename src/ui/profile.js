/* Profile and Settings sheet, opened by the person icon. Fields save on edit (change event).
   The API key is only ever shown masked; typing a new one replaces it. */
GymLog.ui.openProfile = function () {
  const core = GymLog.ui.core();
  const esc = GymLog.ui.esc;
  const sheet = document.createElement('div');
  sheet.className = 'sheet sheet-full';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'Profile and Settings');
  sheet.innerHTML = '<div class="sheet-head"><h2>Profile &amp; Settings</h2><button class="btn btn-ghost x">Done</button></div>' +
    '<div class="seg ptabs"><button data-t="profile" class="on">Profile</button><button data-t="settings">Settings</button></div><div class="sheet-body" id="pbody"></div>';
  document.body.appendChild(sheet);
  sheet.querySelector('.x').addEventListener('click', () => sheet.remove());
  const body = sheet.querySelector('#pbody');

  const txt = (label, name, val, type) => '<label class="field">' + label + '<input data-f="' + name + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' inputmode="decimal"' : '') + ' value="' + esc(val == null ? '' : val) + '"></label>';
  const sel = (label, name, opts, val) => '<label class="field">' + label + '<select data-f="' + name + '"><option value="">Not set</option>' +
    opts.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
  const area = (label, name, val) => '<label class="field">' + label + '<textarea data-f="' + name + '" rows="3">' + esc(val == null ? '' : val) + '</textarea></label>';
  const freqKey = (f) => (f ? (f.kind === 'everyOtherDay' ? 'eod' : 'd' + f.days) : '');
  const EQUIP = ['Barbell', 'Dumbbells', 'Machines', 'Cables', 'Bodyweight only', 'Kettlebells', 'Bands'];

  function renderProfile() {
    const p = core.getProfile(), b = p.background;
    const freqs = core.trainingFrequencyOptions().map((f) => f.kind === 'everyOtherDay' ? ['eod', 'Every other day'] : ['d' + f.days, f.days + ' days a week']);
    body.innerHTML =
      '<div class="card"><h3 class="card-title">About you</h3>' + txt('First name (optional)', 'firstName', p.firstName) +
        '<p class="sub">Used for the greeting on Today. Stays on this phone and is never sent to Claude.</p>' + txt('Age', 'age', p.age, 'number') + txt('Weight (lb)', 'weightLb', p.weightLb, 'number') +
        txt('Height (in)', 'heightIn', p.heightIn, 'number') + sel('Sex (optional)', 'sex', [['female', 'Female'], ['male', 'Male'], ['other', 'Other']], p.sex) + '</div>' +
      '<div class="card"><h3 class="card-title">Goals &amp; schedule</h3>' + txt('Goal', 'goal', p.goal) + sel('Training frequency', 'trainingFrequency', freqs, freqKey(p.trainingFrequency)) +
        txt('Time per Session (min)', 'timePerWorkoutMin', p.timePerWorkoutMin, 'number') +
        '<div class="field">Equipment</div>' + EQUIP.map((e) => '<label class="check"><input type="checkbox" data-equip="' + e + '"' + (p.equipment.includes(e) ? ' checked' : '') + '>' + e + '</label>').join('') +
        area('Injuries / limitations', 'injuries', p.injuries) + '</div>' +
      '<div class="card"><h3 class="card-title">Training background</h3>' +
        sel('Experience level', 'b.experience', [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], b.experience) +
        txt('Years trained', 'b.yearsTrained', b.yearsTrained, 'number') + txt('Last trained regularly', 'b.lastTrainedRegularly', b.lastTrainedRegularly) +
        txt('Current condition', 'b.currentCondition', b.currentCondition) + area('History', 'b.history', b.history) + '</div>';
  }
  const NUMERIC = ['age', 'weightLb', 'heightIn', 'timePerWorkoutMin', 'b.yearsTrained'];
  body.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.equip) {
      core.saveProfile({ equipment: [].map.call(body.querySelectorAll('[data-equip]:checked'), (c) => c.dataset.equip) });
      return;
    }
    const f = t.dataset.f;
    if (!f || !body.querySelector('[data-f="age"]')) return;   // only Profile fields use data-f
    let v = t.value;
    if (NUMERIC.includes(f)) v = v === '' || isNaN(Number(v)) ? null : Number(v);
    if (f === 'trainingFrequency') v = v === 'eod' ? { kind: 'everyOtherDay' } : v ? { kind: 'daysPerWeek', days: Number(v.slice(1)) } : null;
    if (f.startsWith('b.')) core.saveProfile({ background: { [f.slice(2)]: v } }); else core.saveProfile({ [f]: v });
  });

  function renderSettings() {
    const masked = core.getMaskedApiKey();
    const rest = core.getRestTimer();
    const beeps = core.getCountdownBeeps();
    body.innerHTML = '<div class="card"><h3 class="card-title">Claude</h3>' +
      '<label class="field">Anthropic API key<input id="pkey" type="password" autocomplete="off" placeholder="' + (masked ? esc(masked) : 'Paste your key') + '"></label>' +
      '<p class="sub mt-2">Stored only on this phone. ' + (masked ? 'A key is saved; enter a new one to replace it.' : 'No key saved yet.') + '</p>' +
      '<label class="field">Model<select id="pmodel">' + core.modelOptions().map((m) => '<option value="' + m.id + '"' + (m.id === core.getModel() ? ' selected' : '') + '>' + m.label + '</option>').join('') + '</select></label></div>' +
      '<div class="card"><h3 class="card-title">Rest timer</h3>' +
      '<label class="check"><input type="checkbox" id="prest"' + (rest.enabled ? ' checked' : '') + '>Start a rest countdown after each Set</label>' +
      '<div class="seg rest-seg" role="group" aria-label="Rest length">' + core.restTimerLengths().map((n) => '<button data-rest="' + n + '" aria-pressed="' + (n === rest.seconds) + '"' + (n === rest.seconds ? ' class="on"' : '') + '>' + n + 's</button>').join('') + '</div>' +
      '<p class="sub mt-2">Off by default. Rest alerts (flash, beep, vibration) only work while Gym Log is open on your screen; the screen is kept awake during a rest.</p></div>' +
      '<div class="card"><h3 class="card-title">Countdown beeps</h3>' +
      '<label class="check"><input type="checkbox" id="pbeeps"' + (beeps ? ' checked' : '') + '>Beep each second at the end of a countdown</label>' +
      '<p class="sub mt-2">Beep each second for the last 5 seconds. The final beep and flash always play. Alerts only work while the app is open.</p></div>' +
      '<div class="card"><h3 class="card-title">Feedback</h3><button class="list-row tap" id="fbopen">Write a feedback note<span class="val">' + core.listFeedbackNotes().length + ' saved</span></button>' +
      '<p class="sub mt-2">Notes stay on this phone. Copy them out when you want to share them.</p></div>' +
      '<div class="card"><h3 class="card-title">Units</h3><p class="sub">Weights are in pounds (lb) only.</p></div>' +
      '<div class="card"><h3 class="card-title">Backup</h3><div class="actions"><button class="btn btn-secondary" id="bexp">Export data</button><button class="btn btn-secondary" id="bimp">Import data</button></div>' +
      '<input id="bfile" type="file" accept="application/json,.json" hidden>' +
      '<p class="sub mt-2">Saves a file you can keep in iCloud Drive. Your API key is never included.</p><p class="sub mt-2" id="bmsg" role="status"></p></div>';
    body.querySelector('#pkey').addEventListener('change', (e) => { if (e.target.value.trim()) { core.setApiKey(e.target.value); renderSettings(); } });
    body.querySelector('#pmodel').addEventListener('change', (e) => core.setModel(e.target.value));
    const saveRest = (patch) => { core.saveRestTimer(Object.assign(core.getRestTimer(), patch)); renderSettings(); };
    body.querySelector('#prest').addEventListener('change', (e) => saveRest({ enabled: e.target.checked }));
    body.querySelector('#pbeeps').addEventListener('change', (e) => { core.saveCountdownBeeps(e.target.checked); renderSettings(); });
    body.querySelectorAll('[data-rest]').forEach((b) => b.addEventListener('click', () => saveRest({ seconds: Number(b.dataset.rest) })));
    body.querySelector('#fbopen').addEventListener('click', () => { GymLog.ui.openFeedback('Profile'); });
    wireBackup();
  }

  // Export: one JSON file, shared via the share sheet where files can be shared (iPhone: Save to Files / iCloud Drive), else downloaded.
  // Import: pick a file; confirm first because it replaces everything (including an active Session).
  function wireBackup() {
    const msg = (t) => { body.querySelector('#bmsg').textContent = t; };
    body.querySelector('#bexp').addEventListener('click', async () => {
      const name = 'gym-log-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      const file = new File([JSON.stringify(core.exportBackup(), null, 2)], name, { type: 'application/json' });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Gym Log backup' }); msg('Backup shared.'); return; }
      } catch (err) { if (err && err.name === 'AbortError') return; }   // cancelled: do nothing; other errors: fall back to download
      const url = URL.createObjectURL(file), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      msg('Backup downloaded as ' + name + '.');
    });
    const input = body.querySelector('#bfile');
    body.querySelector('#bimp').addEventListener('click', () => { input.value = ''; input.click(); });
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      if (!confirm('Import this backup? It will replace ALL your current data on this phone (Profile, Workout Plan, history and any Session in progress). This cannot be undone.')) return;
      let text;
      try { text = await f.text(); } catch (err) { msg('Could not read that file. Nothing was changed.'); return; }
      const r = core.importBackup(text);
      if (!r.ok) { msg(r.message); return; }
      location.reload();
    });
  }

  const show = (t) => {
    sheet.querySelectorAll('.ptabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === t));
    (t === 'settings' ? renderSettings : renderProfile)();
  };
  sheet.querySelector('.ptabs').addEventListener('click', (e) => { if (e.target.dataset.t) show(e.target.dataset.t); });
  show('profile');
};
