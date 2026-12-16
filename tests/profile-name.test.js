/* Optional first name in the Profile, and the Today greeting. Clock = the `now` input. In-memory storage, fake assistant. */
(function () {
const mk = (storage, assistant) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage(), assistant });
const at = (h) => new Date(2026, 2, 10, h, 30).getTime();

test('profile name: empty by default, saved, trimmed and cleared', () => {
  const c = mk();
  assertEqual(c.getProfile().firstName, null);
  c.saveProfile({ firstName: '  Sam ' });
  assertEqual(c.getProfile().firstName, 'Sam');
  c.saveProfile({ firstName: '' });
  assertEqual(c.getProfile().firstName, null);
});

test('profile name: must be a short string', () => {
  const c = mk();
  let err = null;
  try { c.saveProfile({ firstName: 'x'.repeat(41) }); } catch (e) { err = e; }
  assertTrue(!!err, 'too long should throw');
  err = null;
  try { c.saveProfile({ firstName: 42 }); } catch (e) { err = e; }
  assertTrue(!!err, 'non-string should throw');
  assertEqual(c.getProfile().firstName, null);
});

test('greeting: morning, afternoon and evening from the clock', () => {
  const c = mk(); c.saveProfile({ firstName: 'Sam' });
  assertEqual(c.getGreeting({ now: at(5) }), 'Good morning, Sam');
  assertEqual(c.getGreeting({ now: at(11) }), 'Good morning, Sam');
  assertEqual(c.getGreeting({ now: at(12) }), 'Good afternoon, Sam');
  assertEqual(c.getGreeting({ now: at(16) }), 'Good afternoon, Sam');
  assertEqual(c.getGreeting({ now: at(17) }), 'Good evening, Sam');
  assertEqual(c.getGreeting({ now: at(23) }), 'Good evening, Sam');
  assertEqual(c.getGreeting({ now: at(2) }), 'Good evening, Sam');
});

test('greeting: omitted when no name is set', () => {
  assertEqual(mk().getGreeting({ now: at(9) }), null);
  const c = mk(); c.saveProfile({ firstName: '   ' });
  assertEqual(c.getGreeting({ now: at(9) }), null);
});

test('profile name: round-trips through backup, old backups without it still import, bad ones are rejected', () => {
  const a = mk(); a.saveProfile({ firstName: 'Sam', age: 30 });
  const file = JSON.parse(JSON.stringify(a.exportBackup()));
  const b = mk();
  assertTrue(b.importBackup(JSON.stringify(file)).ok);
  assertEqual(b.getProfile().firstName, 'Sam');
  delete file.data.profile.firstName;
  assertTrue(mk().importBackup(JSON.stringify(file)).ok, 'backup without a name');
  file.data.profile.firstName = 7;
  assertTrue(mk().importBackup(JSON.stringify(file)).ok === false, 'number name');
  file.data.profile.firstName = 'x'.repeat(100);
  assertTrue(mk().importBackup(JSON.stringify(file)).ok === false, 'long name');
});

test('profile name: is not sent to Claude or included in the copied context', async () => {
  const calls = [];
  const assistant = { async complete(req) { calls.push(JSON.stringify(req)); return JSON.stringify({ days: [{ name: 'A', exercises: [{ name: 'Squat', sets: 3, reps: 5, weight: 100 }] }] }); } };
  const c = mk(null, assistant);
  c.setApiKey('sk-ant-fake-key-1234');
  c.saveProfile({ firstName: 'Zebediah', age: 30 });
  await c.proposePlan({});
  assertTrue(calls.length === 1 && calls[0].indexOf('Zebediah') < 0, 'plan request must not contain the name');
  assertTrue(c.copyMyContext({}).text.indexOf('Zebediah') < 0, 'copied context must not contain the name');
});
})();
