/* Backup export/import through the core's public operations, in-memory storage fake. Fake values only. */
const bCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const FAKE_KEY = 'sk-fake-test-key-1234';

function populated() {
  const storage = GymLog.createMemoryStorage();
  const core = bCore(storage);
  core.saveProfile({ age: 30, weightLb: 170, equipment: ['Barbell'], background: { history: 'Fake history' } });
  core.setModel('opus-5.5');
  core.setApiKey(FAKE_KEY);
  core.addWorkoutDay('Arms');
  core.getExerciseLibrary();
  core.startSession('day-push');
  core.logSet('ex-bench-press', 140, 8);
  core.finishSession('felt fine');
  core.startSession('day-pull');
  core.logSet('ex-barbell-row', 120, 8);
  return { storage, core };
}
const snapshot = (core) => ({
  profile: core.getProfile(), model: core.getModel(), plan: core.getWorkoutPlan(), library: core.getExerciseLibrary(),
  active: core.getActiveSession(), finished: core.listFinishedSessions(),
});

test('an export has a version and holds Profile, model, plan, library and Sessions', () => {
  const b = populated().core.exportBackup();
  assertEqual(b.version, 1);
  assertEqual(b.data.profile.age, 30);
  assertEqual(b.data.claudeModel, 'opus-5.5');
  assertTrue(b.data.workoutPlan.days.some((d) => d.name === 'Arms'), 'plan');
  assertTrue(b.data.exerciseLibrary.length > 0, 'library');
  assertEqual(b.data.sessions.length, 2);
});

test('an export never contains the API key', () => {
  const b = populated().core.exportBackup();
  const text = JSON.stringify(b);
  assertTrue(text.indexOf(FAKE_KEY) < 0, 'key value leaked');
  assertTrue(text.toLowerCase().indexOf('apikey') < 0, 'apiKey field present');
});

test('exporting then importing into fresh storage restores equal data', () => {
  const { core } = populated();
  const text = JSON.stringify(core.exportBackup());
  const fresh = bCore();
  const r = fresh.importBackup(text);
  assertEqual(r.ok, true);
  assertEqual(snapshot(fresh), snapshot(core));
});

test('an import leaves the API key on this phone alone', () => {
  const text = JSON.stringify(populated().core.exportBackup());
  const other = bCore();
  other.setApiKey('sk-fake-other-9999');
  other.importBackup(text);
  assertEqual(other.getApiKey(), 'sk-fake-other-9999');
});

test('an import replaces everything, including an active Session', () => {
  const fileCore = bCore();
  fileCore.saveProfile({ age: 41 });
  const text = JSON.stringify(fileCore.exportBackup());
  const { core } = populated();
  assertTrue(core.getActiveSession() !== null);
  assertEqual(core.importBackup(text).ok, true);
  assertEqual(core.getActiveSession(), null);
  assertEqual(core.listFinishedSessions(), []);
  assertEqual(core.getProfile().age, 41);
  assertEqual(core.getProfile().equipment, []);
  assertEqual(core.getModel(), 'sonnet-5.5');
});

test('an active Session in the file becomes the active Session', () => {
  const { core } = populated();
  const text = JSON.stringify(core.exportBackup());
  const fresh = bCore();
  fresh.importBackup(text);
  assertEqual(fresh.getActiveSession().dayName, 'Pull');
});

test('the import is used by a core re-created on the same storage', () => {
  const text = JSON.stringify(populated().core.exportBackup());
  const storage = GymLog.createMemoryStorage();
  bCore(storage).importBackup(text);
  assertEqual(bCore(storage).getWorkoutPlan().days.some((d) => d.name === 'Arms'), true);
});

const rejects = (name, mutate) => test('bad file changes nothing and says why: ' + name, () => {
  const { core, storage } = populated();
  const good = core.exportBackup();
  const bad = typeof mutate === 'string' ? mutate : JSON.stringify(mutate(JSON.parse(JSON.stringify(good))));
  const before = JSON.stringify(snapshot(core));
  const r = core.importBackup(bad);
  assertEqual(r.ok, false);
  assertTrue(typeof r.message === 'string' && r.message.length > 5, 'message');
  assertEqual(JSON.stringify(snapshot(core)), before);
  assertEqual(JSON.stringify(snapshot(bCore(storage))), before);
});
rejects('not JSON', 'this is not json {');
rejects('JSON but not an object', '[1,2]');
rejects('no version', (b) => { delete b.version; return b; });
rejects('unknown version', (b) => { b.version = 99; return b; });
rejects('plan without days', (b) => { b.data.workoutPlan = { days: 'x' }; return b; });
rejects('exercise with bad sets', (b) => { b.data.workoutPlan.days[0].exercises[0].sets = 'three'; return b; });
rejects('profile not an object', (b) => { b.data.profile = 5; return b; });
rejects('sessions not a list', (b) => { b.data.sessions = {}; return b; });
rejects('session with unknown status', (b) => { b.data.sessions[0].status = 'weird'; return b; });
rejects('two active Sessions', (b) => { b.data.sessions[0].status = 'active'; return b; });
rejects('library entry without a name', (b) => { b.data.exerciseLibrary = [{ id: 'x' }]; return b; });
rejects('model not a string', (b) => { b.data.claudeModel = 7; return b; });
rejects('missing data section', (b) => { delete b.data.sessions; return b; });

test('an import can also be given the parsed object', () => {
  const b = populated().core.exportBackup();
  assertEqual(bCore().importBackup(b).ok, true);
});
