/* Countdown beeps setting (on/off, default on) through the core's public operations. In-memory storage. */
(function () {
  const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
  const rejects = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };

  test('countdown beeps: on by default', () => {
    assertEqual(mk().getCountdownBeeps(), true);
  });

  test('countdown beeps: a saved choice is kept and survives a new core on the same storage', () => {
    const storage = GymLog.createMemoryStorage();
    mk(storage).saveCountdownBeeps(false);
    assertEqual(mk(storage).getCountdownBeeps(), false);
    mk(storage).saveCountdownBeeps(true);
    assertEqual(mk(storage).getCountdownBeeps(), true);
  });

  test('countdown beeps: a non-boolean is rejected with a clear message and nothing is saved', () => {
    const c = mk();
    c.saveCountdownBeeps(false);
    ['yes', 1, 0, null, undefined, {}, []].forEach((bad) => {
      const msg = rejects(() => c.saveCountdownBeeps(bad));
      assertTrue(!!msg && /countdown beeps/i.test(msg), 'rejected: ' + JSON.stringify(bad));
      assertEqual(c.getCountdownBeeps(), false);
    });
  });

  test('countdown beeps: invalid stored data falls back to on without throwing', () => {
    ['off', 0, null, {}, []].forEach((bad) => {
      const storage = GymLog.createMemoryStorage();
      storage.write('countdownBeeps', bad);
      assertEqual(mk(storage).getCountdownBeeps(), true, JSON.stringify(bad));
    });
  });

  test('countdown beeps: a backup carries the choice and restores it', () => {
    const src = mk(); src.saveCountdownBeeps(false);
    const fresh = mk();
    const r = fresh.importBackup(JSON.stringify(src.exportBackup()));
    assertTrue(r.ok, 'import should succeed: ' + (r.message || ''));
    assertEqual(fresh.getCountdownBeeps(), false);
  });

  test('countdown beeps: a backup without the setting (old, or null) still imports and means on', () => {
    const src = mk(); src.saveCountdownBeeps(false);
    const file = JSON.parse(JSON.stringify(src.exportBackup()));
    delete file.data.countdownBeeps;
    const target = mk(); target.saveCountdownBeeps(false);
    assertTrue(target.importBackup(JSON.stringify(file)).ok, 'old backups must still import');
    assertEqual(target.getCountdownBeeps(), true);
    file.data.countdownBeeps = null;
    const t2 = mk(); t2.saveCountdownBeeps(false);
    assertTrue(t2.importBackup(JSON.stringify(file)).ok, 'null imports');
    assertEqual(t2.getCountdownBeeps(), true);
  });

  test('countdown beeps: a damaged value in a backup is rejected and changes nothing', () => {
    ['on', 1, {}, []].forEach((bad) => {
      const src = mk();
      const file = JSON.parse(JSON.stringify(src.exportBackup()));
      file.data.countdownBeeps = bad;
      const target = mk(); target.saveCountdownBeeps(false);
      const r = target.importBackup(JSON.stringify(file));
      assertTrue(r.ok === false, 'rejected: ' + JSON.stringify(bad));
      assertTrue(/countdownBeeps/.test(r.message), 'names the section');
      assertEqual(target.getCountdownBeeps(), false);
    });
  });
})();
