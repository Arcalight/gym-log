/* Core module: Backup (export all of a person's data to one JSON document; import it back).
   Export is { version, data: { ...one entry per BACKUP_KEYS name } }. The API key is deliberately NOT in
   BACKUP_KEYS and must never be added: a backup file is meant to sit in iCloud Drive.
   Import validates everything first; on any problem it changes nothing and returns { ok:false, message }.
   On success it replaces all backed-up data (including any active Session) and leaves the API key alone. */
(function () {
  const VERSION = 1;
  const UNDO_KEY = 'planUndo'; // plan-replacement Undo (core-assistant.js); deliberately not backed up
  // THE list of what a backup contains. Future tickets that add stored data (e.g. Schedule, Claude plan
  // history) MUST add their storage key here, with a check in `validators` below, or it is lost on restore.
  // name in the file -> storage key. 'workoutPlan' goes through ctx.savePlan (the core caches the plan).
  const BACKUP_KEYS = {
    profile: 'profile',
    claudeModel: 'claudeModel',
    workoutPlan: 'workoutPlan',
    exerciseLibrary: 'exerciseLibrary',
    sessions: 'sessions',
    exerciseGuides: 'exerciseGuides', // guides Claude wrote, keyed by normalized Exercise name (core-guides.js)
    workoutDayHistory: 'workoutDayHistory', // earlier versions of Workout Days changed with "Make permanent" (core-adjust.js)
    feedbackNotes: 'feedbackNotes', // the owner's in-app feedback notes (core-feedback.js)
    restTimer: 'restTimer', // Rest timer on/off and length (core-timer-settings.js)
    countdownBeeps: 'countdownBeeps', // Countdown beeps on/off (core-timer-settings.js)
  };

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isStr = (v) => typeof v === 'string' && v.length > 0;
  const posInt = (v) => Number.isInteger(v) && v >= 1;
  const num0 = (v) => typeof v === 'number' && isFinite(v) && v >= 0;
  const each = (list, fn) => Array.isArray(list) && list.every(fn);

  const optNum = (v) => v === undefined || v === null || num0(v);
  const optStr = (v) => v === undefined || v === null || typeof v === 'string';
  const validProfile = (v) => isObj(v) &&
    ['age', 'weightLb', 'heightIn', 'timePerWorkoutMin'].every((k) => optNum(v[k])) &&
    ['sex', 'goal', 'injuries'].every((k) => optStr(v[k])) &&
    (v.firstName === undefined || v.firstName === null || (typeof v.firstName === 'string' && v.firstName.length <= 40)) &&
    (v.trainingFrequency === undefined || v.trainingFrequency === null || isObj(v.trainingFrequency)) &&
    (v.equipment === undefined || each(v.equipment, (e) => typeof e === 'string')) &&
    // background values are text, or a number (years trained), or empty
    (v.background === undefined || (isObj(v.background) && Object.keys(v.background).every((k) => optStr(v.background[k]) || num0(v.background[k]))));

  // Exercise types (src/exercise-types.js): `type` and `seconds` are optional fields; no type means Weighted, so old backups import.
  // A plan Exercise or snapshot Target must have exactly the fields of its type; a library entry only a valid type.
  const T = () => GymLog.exerciseTypes;
  const target = (t, type) => isObj(t) && T().shapeProblem(Object.assign({}, t, { type }), true) === null;
  const typeOk = (v) => v === undefined || T().isType(v);
  const guideText = (v) => typeof v === 'string' && v.trim().length > 0;
  const guideList = (v) => Array.isArray(v) && v.length > 0 && v.every(guideText);
  const validators = {
    restTimer: (v) => GymLog.restTimerSetting.isValid(v),
    countdownBeeps: (v) => typeof v === 'boolean',
    feedbackNotes: (v) => each(v, (n) => isObj(n) && isStr(n.id) && typeof n.createdAt === 'number' && isFinite(n.createdAt) &&
      typeof n.text === 'string' && n.text.length <= 2000 && typeof n.context === 'string' && n.context.length <= 40) && v.length <= 200,
    workoutDayHistory: (v) => each(v, (h) => isObj(h) && isStr(h.dayId) && typeof h.replacedAt === 'number' && isFinite(h.replacedAt) && T().isPlanDay(h.previous) && T().isPlanDay(h.applied)),
    exerciseGuides: (v) => isObj(v) && Object.keys(v).every((k) => isObj(v[k]) && guideText(v[k].equipment) && guideText(v[k].setup) &&
      guideText(v[k].easier) && guideList(v[k].steps) && guideList(v[k].mistakes)),
    profile: validProfile,
    claudeModel: (v) => isStr(v),
    workoutPlan: (v) => isObj(v) && each(v.days, (d) => T().isPlanDay(d)),
    exerciseLibrary: (v) => each(v, (l) => isObj(l) && isStr(l.id) && isStr(l.name) && typeOk(l.type)),
    sessions: (v) => each(v, (s) => isObj(s) && isStr(s.id) && (s.status === 'active' || s.status === 'finished') &&
      typeof s.startedAt === 'number' && isStr(s.dayId) && typeof s.dayName === 'string' &&
      each(s.exercises, (e) => isObj(e) && isStr(e.exerciseId) && typeof e.name === 'string' && typeOk(e.type) && target(e.target, e.type) &&
        each(e.sets, (st) => T().setProblem(T().typeOf(e), st) === null))) &&
      v.filter((s) => s.status === 'active').length <= 1,
  };
  // Keys that may legitimately be absent (never saved yet) and so are exported as null.
  const OPTIONAL = { profile: 1, claudeModel: 1, exerciseLibrary: 1, sessions: 1, exerciseGuides: 1, workoutDayHistory: 1, feedbackNotes: 1, restTimer: 1, countdownBeeps: 1 };

  const fail = (message) => ({ ok: false, message });

  GymLog.registerCoreModule('backup', (ctx) => ({
    exportBackup() {
      const data = {};
      for (const name of Object.keys(BACKUP_KEYS)) {
        const v = name === 'workoutPlan' ? ctx.getPlan() : ctx.storage.read(BACKUP_KEYS[name]);
        data[name] = v === undefined ? null : ctx.copy(v);
      }
      return { version: VERSION, data };
    },

    // `input` is the file's text or an already-parsed object. Returns { ok: true } or { ok: false, message }.
    importBackup(input) {
      let file = input;
      if (typeof input === 'string') {
        try { file = JSON.parse(input); } catch (e) { return fail('That file is not a Gym Log backup (it is not valid JSON). Nothing was changed.'); }
      }
      if (!isObj(file) || file.version === undefined) return fail('That file is not a Gym Log backup (no version). Nothing was changed.');
      if (file.version !== VERSION) return fail('That backup has version ' + file.version + ', which this app does not understand. Nothing was changed.');
      if (!isObj(file.data)) return fail('The backup has no data section. Nothing was changed.');
      for (const name of Object.keys(BACKUP_KEYS)) {
        const v = file.data[name];
        if (v === undefined && (name === 'exerciseGuides' || name === 'workoutDayHistory' || name === 'feedbackNotes' || name === 'restTimer' || name === 'countdownBeeps')) continue; // backups made before these existed
        if (v === undefined) return fail('The backup is missing "' + name + '". Nothing was changed.');
        if (v === null && OPTIONAL[name]) continue;
        if (!validators[name](v)) return fail('The backup has a damaged "' + name + '" section. Nothing was changed.');
      }
      // All checks passed. Write everything; if a write fails part-way, put the old data back.
      const old = {};
      for (const name of Object.keys(BACKUP_KEYS)) old[name] = name === 'workoutPlan' ? ctx.getPlan() : ctx.storage.read(BACKUP_KEYS[name]);
      const apply = (src) => {
        for (const name of Object.keys(BACKUP_KEYS)) {
          const v = ctx.copy(src[name] === undefined ? null : src[name]);
          if (name === 'workoutPlan') ctx.savePlan(v); else ctx.storage.write(BACKUP_KEYS[name], v);
        }
      };
      try { apply(file.data); } catch (e) {
        try { apply(old); } catch (e2) { /* nothing more we can do */ }
        return fail('Could not save the backup (is the phone out of space?). Your previous data was kept.');
      }
      // Proposals and Undo that pointed at the old data must not outlive it (none of them are part of a backup).
      ctx.storage.write(UNDO_KEY, null);
      ctx.onDataReplaced.forEach((fn) => fn());
      return { ok: true };
    },
  }));
})();
