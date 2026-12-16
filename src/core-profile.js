/* Core module: Profile (a person's own details) and Settings (API key, Claude model).
   Profile and Settings use separate storage keys so a later export can include the Profile and model
   but never the API key. Pounds only. */
(function () {
  const PROFILE_KEY = 'profile', MODEL_KEY = 'claudeModel', API_KEY_KEY = 'apiKey';
  const MODELS = [
    { id: 'sonnet-5.5', label: 'Sonnet 5.5' },
    { id: 'haiku-5.5', label: 'Haiku 5.5' },
    { id: 'opus-5.5', label: 'Opus 5.5' },
  ];
  const FREQUENCIES = [2, 3, 4, 5].map((days) => ({ kind: 'daysPerWeek', days })).concat([{ kind: 'everyOtherDay' }]);

  const emptyProfile = () => ({
    firstName: null, age: null, weightLb: null, heightIn: null, sex: null, goal: null,
    trainingFrequency: null, timePerWorkoutMin: null, equipment: [], injuries: null,
    background: { experience: null, yearsTrained: null, lastTrainedRegularly: null, currentCondition: null, history: null },
  });
  const NAME_MAX = 40; // first name: optional, short, never sent to Claude
  const blank = (v) => (v === undefined || v === null || v === '' ? null : v);

  GymLog.registerCoreModule('profile', (ctx) => {
    const load = () => {
      const saved = ctx.storage.read(PROFILE_KEY) || {};
      const p = Object.assign(emptyProfile(), saved);
      p.background = Object.assign(emptyProfile().background, saved.background || {});
      return p;
    };
    return {
      getProfile: () => ctx.copy(load()),
      // Merges the given fields into the saved Profile. Empty string or null clears a field.
      saveProfile(patch) {
        const p = load();
        const { background, equipment, trainingFrequency } = patch;
        for (const k of Object.keys(patch)) {
          if (k === 'background' || k === 'equipment' || k === 'trainingFrequency') continue;
          if (!(k in p)) throw new Error('unknown Profile field ' + k);
          p[k] = blank(patch[k]);
          if (k === 'firstName') {
            if (p[k] !== null && typeof p[k] !== 'string') throw new Error('First name must be text');
            p[k] = p[k] === null ? null : p[k].trim() || null;
            if (p[k] !== null && p[k].length > NAME_MAX) throw new Error('First name can be at most ' + NAME_MAX + ' characters');
          }
        }
        if (equipment !== undefined) p.equipment = ctx.copy(equipment || []);
        if (trainingFrequency !== undefined) {
          const f = blank(trainingFrequency);
          if (f && !FREQUENCIES.some((o) => JSON.stringify(o) === JSON.stringify(f))) throw new Error('unsupported training frequency');
          p.trainingFrequency = f && ctx.copy(f);
        }
        if (background) for (const k of Object.keys(background)) {
          if (!(k in p.background)) throw new Error('unknown background field ' + k);
          p.background[k] = blank(background[k]);
        }
        ctx.storage.write(PROFILE_KEY, p);
      },
      trainingFrequencyOptions: () => ctx.copy(FREQUENCIES),

      // Settings. The key lives only in its own storage key and is never part of the Profile.
      getModel: () => ctx.storage.read(MODEL_KEY) || MODELS[0].id,
      modelOptions: () => ctx.copy(MODELS),
      setModel(id) {
        if (!MODELS.some((m) => m.id === id)) throw new Error('unknown model');
        ctx.storage.write(MODEL_KEY, id);
      },
      getApiKey: () => ctx.storage.read(API_KEY_KEY) || null,
      setApiKey: (key) => ctx.storage.write(API_KEY_KEY, (key || '').trim() || null),
      getMaskedApiKey() {
        const k = ctx.storage.read(API_KEY_KEY);
        return k ? '\u2022\u2022\u2022\u2022' + k.slice(-4) : null;
      },
    };
  });
})();
