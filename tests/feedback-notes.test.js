/* In-app feedback notes: stored on the phone, newest first, limits, Markdown copy, backup. In-memory storage fake. */
(function () {
const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
const at = (d, h) => new Date(2026, 2, d, h === undefined ? 12 : h).getTime();
const throws = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };

test('feedback notes: none at first', () => {
  assertEqual(mk().listFeedbackNotes(), []);
});

test('feedback notes: saved with id, time, text and screen; listed newest first; persisted', () => {
  const st = GymLog.createMemoryStorage(), c = mk(st);
  const a = c.addFeedbackNote({ text: '  Bigger Log Set  ', context: 'Session', now: at(10) });
  c.addFeedbackNote({ text: 'Dark chart', context: 'History', now: at(11) });
  const list = mk(st).listFeedbackNotes();
  assertEqual(list.map((n) => n.text), ['Dark chart', 'Bigger Log Set']);
  assertEqual([list[1].id, list[1].createdAt, list[1].context], [a.id, at(10), 'Session']);
  assertTrue(typeof a.id === 'string' && a.id.length > 0);
});

test('feedback notes: empty text is refused; a missing screen becomes "App"', () => {
  const c = mk();
  assertTrue(throws(() => c.addFeedbackNote({ text: '   ', context: 'Today' })) !== null);
  assertEqual(c.addFeedbackNote({ text: 'hi', now: at(1) }).context, 'App');
  assertEqual(c.listFeedbackNotes().length, 1);
});

test('feedback notes: one note is at most 2000 characters', () => {
  const c = mk();
  assertEqual(c.addFeedbackNote({ text: 'x'.repeat(2000), context: 'Today' }).text.length, 2000);
  const msg = throws(() => c.addFeedbackNote({ text: 'x'.repeat(2001), context: 'Today' }));
  assertTrue(msg && msg.indexOf('2000') >= 0, 'message names the limit: ' + msg);
  assertEqual(c.listFeedbackNotes().length, 1);
});

test('feedback notes: the list holds at most 200, with a clear message; deleting makes room', () => {
  const c = mk();
  for (let i = 0; i < 200; i++) c.addFeedbackNote({ text: 'n' + i, context: 'Today', now: at(1) + i });
  const msg = throws(() => c.addFeedbackNote({ text: 'one too many', context: 'Today' }));
  assertTrue(msg && msg.indexOf('200') >= 0, 'message names the limit: ' + msg);
  assertEqual(c.listFeedbackNotes().length, 200);
  c.deleteFeedbackNote(c.listFeedbackNotes()[0].id);
  c.addFeedbackNote({ text: 'fits now', context: 'Today' });
  assertEqual(c.listFeedbackNotes().length, 200);
});

test('feedback notes: delete removes just that note', () => {
  const c = mk();
  const a = c.addFeedbackNote({ text: 'A', context: 'Today', now: at(1) });
  c.addFeedbackNote({ text: 'B', context: 'Today', now: at(2) });
  c.deleteFeedbackNote(a.id);
  assertEqual(c.listFeedbackNotes().map((n) => n.text), ['B']);
});

test('feedback notes: Markdown copy is a checklist, newest first, with date and screen', () => {
  const c = mk();
  assertEqual(c.feedbackNotesMarkdown(), '');
  c.addFeedbackNote({ text: 'First idea', context: 'Today', now: at(9) });
  c.addFeedbackNote({ text: 'Line one\nline two', context: 'Session', now: at(10) });
  assertEqual(c.feedbackNotesMarkdown(), '- [ ] Line one\n  line two (2026-03-10, Session)\n- [ ] First idea (2026-03-09, Today)');
});

test('feedback notes: included in a backup and restored; old backups without them still import; bad ones are rejected', () => {
  const a = mk();
  a.addFeedbackNote({ text: 'Keep me', context: 'Profile', now: at(5) });
  const file = JSON.parse(JSON.stringify(a.exportBackup()));
  const b = mk();
  assertTrue(b.importBackup(JSON.stringify(file)).ok);
  assertEqual(b.listFeedbackNotes().map((n) => n.text), ['Keep me']);
  delete file.data.feedbackNotes;
  assertTrue(mk().importBackup(JSON.stringify(file)).ok, 'old backup without notes');
  file.data.feedbackNotes = [{ id: 'x', createdAt: 'yesterday', text: 'bad', context: 'Today' }];
  assertTrue(mk().importBackup(JSON.stringify(file)).ok === false, 'bad createdAt');
  file.data.feedbackNotes = [{ id: 'x', createdAt: 1, text: 'y'.repeat(2001), context: 'Today' }];
  assertTrue(mk().importBackup(JSON.stringify(file)).ok === false, 'too long');
});

test('feedback notes: never sent to Claude (not in the copied context)', () => {
  const c = mk();
  c.addFeedbackNote({ text: 'Zebra stripes', context: 'Today' });
  assertTrue(c.copyMyContext({}).text.indexOf('Zebra') < 0);
});
})();
