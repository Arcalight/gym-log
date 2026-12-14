/* Profile and Settings sheet, opened by the person icon. Fields save on edit (change event).
   The API key is only ever shown masked; typing a new one replaces it. */
GymLog.ui.openProfile = function () {
  const core = GymLog.ui.core();
  const esc = GymLog.ui.esc;
  if (!document.getElementById('profile-css')) {
    const st = document.createElement('style');
    st.id = 'profile-css';
    st.textContent = '.psheet{position:fixed;inset:0;background:#f2f2f7;z-index:50;display:flex;flex-direction:column;max-width:520px;margin:0 auto;padding-top:env(safe-area-inset-top)}' +
      '.psheet header{display:flex;align-items:center;padding:12px 16px}.psheet h2{margin:0;font-size:22px;flex:1}.psheet .x{background:none;color:#0a84ff;font-size:16px}' +
      '.ptabs{display:flex;margin:0 16px 8px;background:#e3e3e8;border-radius:9px;padding:2px}.ptabs button{flex:1;padding:7px;background:none;border-radius:7px}.ptabs .on{background:#fff;font-weight:600}' +
      '.psheet label{display:block;margin-top:10px;font-size:13px;color:#6b6b73}.psheet input,.psheet select,.psheet textarea{width:100%;font:inherit;font-size:16px;padding:8px;border:1px solid #d6d6db;border-radius:8px;background:#fff;margin-top:3px}' +
      '.psheet h3{margin:0 0 4px;font-size:15px}.psheet .chk{display:inline-block;margin:6px 10px 0 0;color:#111;font-size:15px}.psheet .chk input{width:auto;margin-right:4px}';
    document.head.appendChild(st);
  }
  const sheet = document.createElement('div');
  sheet.className = 'psheet';
  sheet.innerHTML = '<header><h2>Profile &amp; Settings</h2><button class="x">Done</button></header>' +
    '<div class="ptabs"><button data-t="profile" class="on">Profile</button><button data-t="settings">Settings</button></div><div class="scroll" id="pbody"></div>';
  document.body.appendChild(sheet);
  sheet.querySelector('.x').addEventListener('click', () => sheet.remove());
  const body = sheet.querySelector('#pbody');

  const txt = (label, name, val, type) => '<label>' + label + '<input data-f="' + name + '" type="' + (type || 'text') + '"' + (type === 'number' ? ' inputmode="decimal"' : '') + ' value="' + esc(val == null ? '' : val) + '"></label>';
  const sel = (label, name, opts, val) => '<label>' + label + '<select data-f="' + name + '"><option value="">Not set</option>' +
    opts.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
  const area = (label, name, val) => '<label>' + label + '<textarea data-f="' + name + '" rows="3">' + esc(val == null ? '' : val) + '</textarea></label>';
  const freqKey = (f) => (f ? (f.kind === 'everyOtherDay' ? 'eod' : 'd' + f.days) : '');
  const EQUIP = ['Barbell', 'Dumbbells', 'Machines', 'Cables', 'Bodyweight only', 'Kettlebells', 'Bands'];

  function renderProfile() {
    const p = core.getProfile(), b = p.background;
    const freqs = core.trainingFrequencyOptions().map((f) => f.kind === 'everyOtherDay' ? ['eod', 'Every other day'] : ['d' + f.days, f.days + ' days a week']);
    body.innerHTML =
      '<div class="card"><h3>About you</h3>' + txt('Age', 'age', p.age, 'number') + txt('Weight (lb)', 'weightLb', p.weightLb, 'number') +
        txt('Height (in)', 'heightIn', p.heightIn, 'number') + sel('Sex (optional)', 'sex', [['female', 'Female'], ['male', 'Male'], ['other', 'Other']], p.sex) + '</div>' +
      '<div class="card"><h3>Goals &amp; schedule</h3>' + txt('Goal', 'goal', p.goal) + sel('Training frequency', 'trainingFrequency', freqs, freqKey(p.trainingFrequency)) +
        txt('Time per workout (min)', 'timePerWorkoutMin', p.timePerWorkoutMin, 'number') +
        '<label>Equipment</label>' + EQUIP.map((e) => '<label class="chk"><input type="checkbox" data-equip="' + e + '"' + (p.equipment.includes(e) ? ' checked' : '') + '>' + e + '</label>').join('') +
        area('Injuries / limitations', 'injuries', p.injuries) + '</div>' +
      '<div class="card"><h3>Training background</h3>' +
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
    body.innerHTML = '<div class="card"><h3>Claude</h3>' +
      '<label>Anthropic API key<input id="pkey" type="password" autocomplete="off" placeholder="' + (masked ? esc(masked) : 'Paste your key') + '"></label>' +
      '<p class="sub">Stored only on this phone. ' + (masked ? 'A key is saved; enter a new one to replace it.' : 'No key saved yet.') + '</p>' +
      '<label>Model<select id="pmodel">' + core.modelOptions().map((m) => '<option value="' + m.id + '"' + (m.id === core.getModel() ? ' selected' : '') + '>' + m.label + '</option>').join('') + '</select></label></div>' +
      '<div class="card"><h3>Units</h3><p class="sub">Weights are in pounds (lb) only.</p></div>';
    body.querySelector('#pkey').addEventListener('change', (e) => { if (e.target.value.trim()) { core.setApiKey(e.target.value); renderSettings(); } });
    body.querySelector('#pmodel').addEventListener('change', (e) => core.setModel(e.target.value));
  }

  const show = (t) => {
    sheet.querySelectorAll('.ptabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === t));
    (t === 'settings' ? renderSettings : renderProfile)();
  };
  sheet.querySelector('.ptabs').addEventListener('click', (e) => { if (e.target.dataset.t) show(e.target.dataset.t); });
  show('profile');
};
