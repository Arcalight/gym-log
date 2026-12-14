/* Core module: Exercise Guides (what the equipment looks like, setup, steps, common mistakes, an easier option).
   Sources, in order: guides Claude wrote that this phone stored (key 'exerciseGuides', in the backup), then the built-in
   guides in guide-seeds.js (starter plan Exercises: no key or network needed). Anything else is written by Claude on first open
   and kept. Guides are keyed by the NORMALIZED Exercise name (lower case, spaces collapsed), NOT the Exercise id, so the
   same name shares one guide. Renaming an Exercise copies its stored guide to the new name (ctx.onExerciseRenamed); the old one stays.
   The reply from Claude is validated here BEFORE it is shown or stored. The adapter is the same injected one as core-assistant.js:
     assistant.complete({ apiKey, model, system, user, schema }) -> Promise<string> (a JSON document), rejecting with an Error whose `kind` is one of
     'auth' 'rate-limit' 'server' 'network' 'refused' 'cut-off' 'bad-response'. */
(function () {
  const API_KEY_KEY = 'apiKey', MODEL_KEY = 'claudeModel', DEFAULT_MODEL = 'sonnet-5.5'; // same storage keys as core-profile.js (core modules cannot call each other)
  const GUIDES_KEY = 'exerciseGuides';
  const BATCH_MAX = 12; // guides asked for in one background call; the rest are written when the person opens them
  const LIMITS = { text: 600, step: 300, steps: 10, mistakes: 6 };
  const MESSAGES = {
    'no-key': 'Add your Anthropic API key in Settings (the person icon, top right) and Claude will write this guide for you.',
    auth: 'Claude did not accept your API key. Check it in Settings (the person icon, top right): it may be mistyped, revoked, or out of credit.',
    'rate-limit': 'Claude is busy or you have reached a usage limit. Wait a minute and try again.',
    server: 'Claude is having trouble right now. Try again later.',
    network: 'Could not reach Claude. You may be offline: connect to the internet and try again. The video and photo buttons need a connection too.',
    refused: 'Claude declined to write this guide. Try again.',
    'cut-off': 'The guide was too long for Claude to finish. Try again.',
    'bad-response': 'Claude sent back something this app could not read. Try again.',
    unknown: 'Something went wrong talking to Claude. Try again.',
    invalid: 'Claude sent back a guide this app could not use, so nothing was saved. Try again.',
  };
  const fail = (kind) => ({ status: 'error', kind, message: MESSAGES[kind] });
  const kindOf = (e) => (e && MESSAGES[e.kind] ? e.kind : 'unknown');

  const norm = (n) => (typeof n === 'string' ? n.trim().replace(/\s+/g, ' ').toLowerCase() : '');
  const clean = (s) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ') : '');
  const textOk = (s, max) => s.length > 0 && s.length <= max;

  // A clean { equipment, setup, steps, mistakes, easier } or null when the value is not a usable guide.
  function validGuide(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const equipment = clean(raw.equipment), setup = clean(raw.setup), easier = clean(raw.easier);
    if (!textOk(equipment, LIMITS.text) || !textOk(setup, LIMITS.text) || !textOk(easier, LIMITS.text)) return null;
    const list = (v, max) => {
      if (!Array.isArray(v) || v.length < 1 || v.length > max) return null;
      const out = v.map(clean);
      return out.every((t) => textOk(t, LIMITS.step)) ? out : null;
    };
    const steps = list(raw.steps, LIMITS.steps), mistakes = list(raw.mistakes, LIMITS.mistakes);
    return steps && mistakes ? { equipment, setup, steps, mistakes, easier } : null;
  }

  GymLog.registerCoreModule('guides', (ctx) => {
    const inFlight = {};
    const seeds = {};
    (GymLog.guideSeeds || []).forEach((g) => { seeds[norm(g.name)] = g; });
    const stored = () => ctx.storage.read(GUIDES_KEY) || {};
    // A renamed Exercise keeps its Claude-written guide: copy it to the new name unless that name already has one. The old one stays.
    ctx.onExerciseRenamed.push((oldName, newName) => {
      const all = stored(), from = all[norm(oldName)];
      if (from && !all[norm(newName)]) { all[norm(newName)] = from; ctx.storage.write(GUIDES_KEY, all); }
    });

    function find(name) {
      const k = norm(name);
      const s = stored()[k];
      if (s) return Object.assign({}, ctx.copy(s), { source: 'claude' });
      const b = seeds[k];
      return b ? Object.assign(ctx.copy({ equipment: b.equipment, setup: b.setup, steps: b.steps, mistakes: b.mistakes, easier: b.easier }), { source: 'built-in' }) : null;
    }
    function keep(name, guide) {
      const all = stored();
      all[norm(name)] = guide;
      ctx.storage.write(GUIDES_KEY, all);
    }
    // Calls Claude. Returns { reply } with the parsed JSON, or an error result.
    async function ask(names, schema) {
      const apiKey = ctx.storage.read(API_KEY_KEY);
      if (!apiKey) return fail('no-key');
      let text;
      try {
        text = await ctx.assistant.complete({ apiKey, model: ctx.storage.read(MODEL_KEY) || DEFAULT_MODEL,
          system: GymLog.guidePrompts.system, user: GymLog.guidePrompts.userMessage(names), schema });
      } catch (e) { return fail(kindOf(e)); }
      try { return { reply: JSON.parse(text) }; } catch (e) { return fail('invalid'); }
    }

    return {
      // The guide for an Exercise name, or null. Works offline.
      getExerciseGuide: (name) => find(name),
      // Web searches for the exact name (opened in a new tab by the UI).
      getExerciseGuideLinks(name) {
        const n = encodeURIComponent(clean(name));
        return { video: 'https://www.youtube.com/results?search_query=' + n + '%20exercise%20form', photos: 'https://www.google.com/search?tbm=isch&q=' + n + '%20exercise' };
      },
      // Opening an Exercise: returns the guide we have, else asks Claude once and keeps a valid answer.
      async fetchExerciseGuide(name) {
        const have = find(name);
        if (have) return { status: 'ok', guide: have };
        const k = norm(name);
        if (!inFlight[k]) {
          inFlight[k] = (async () => {
            const r = await ask([clean(name)], GymLog.guidePrompts.guideSchema);
            if (r.status) return r;
            const g = validGuide(r.reply);
            if (!g) return fail('invalid');
            keep(name, g);
            return { status: 'ok', guide: find(name) };
          })().finally(() => { delete inFlight[k]; });
        }
        return inFlight[k];
      },
      // After a plan is accepted: ONE call for the Exercises that have no guide yet (at most BATCH_MAX). Never throws;
      // failures change nothing, and opening an Exercise later asks again.
      async requestMissingGuides(names) {
        try {
          const want = [], seen = {};
          (names || []).forEach((n) => { const k = norm(n); if (k && !seen[k] && !find(n)) { seen[k] = true; want.push(clean(n)); } });
          const asked = want.slice(0, BATCH_MAX);
          if (!asked.length) return { status: 'ok', added: 0 };
          const r = await ask(asked, GymLog.guidePrompts.batchSchema);
          if (r.status) return r;
          if (!r.reply || !Array.isArray(r.reply.guides)) return fail('invalid');
          const askedKeys = {}; asked.forEach((n) => { askedKeys[norm(n)] = n; });
          let added = 0;
          r.reply.guides.forEach((item) => {
            const k = item && norm(item.name);
            const g = k && askedKeys[k] && validGuide(item);
            if (g && !find(askedKeys[k])) { keep(askedKeys[k], g); added++; }
          });
          return { status: 'ok', added };
        } catch (e) { return fail('unknown'); }
      },
    };
  });
})();
