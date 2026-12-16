/* Rest timer setting (enabled flag + length) through the core's public operations. In-memory storage; fake values only. */
(function () {
  const mk = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });
  const rejects = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };

  test('rest timer: off and 90 seconds by default', () => {
    assertEqual(mk().getRestTimer(), { enabled: false, seconds: 90 });
  });

  test('rest timer: a saved setting is kept, and survives a new core on the same storage', () => {
    const storage = GymLog.createMemoryStorage();
    mk(storage).saveRestTimer({ enabled: true, seconds: 120 });
    assertEqual(mk(storage).getRestTimer(), { enabled: true, seconds: 120 });
  });

  test('rest timer: every allowed length saves; anything else is rejected with a message and nothing is saved', () => {
    const c = mk();
    [30, 60, 90, 120, 180].forEach((s) => { c.saveRestTimer({ enabled: true, seconds: s }); assertEqual(c.getRestTimer().seconds, s); });
    c.saveRestTimer({ enabled: false, seconds: 60 });
    [{ enabled: true, seconds: 45 }, { enabled: true, seconds: '60' }, { enabled: 'yes', seconds: 60 }, { enabled: true }, null, 'x'].forEach((bad) => {
      const msg = rejects(() => c.saveRestTimer(bad));
      assertTrue(!!msg && /rest timer/i.test(msg), 'rejected with a clear message: ' + JSON.stringify(bad));
      assertEqual(c.getRestTimer(), { enabled: false, seconds: 60 });
    });
  });

  const withRest = () => {
    const c = mk();
    c.saveRestTimer({ enabled: true, seconds: 180 });
    return c;
  };

  test('rest timer: a backup carries the setting and restores it', () => {
    const file = JSON.stringify(withRest().exportBackup());
    const fresh = mk();
    const r = fresh.importBackup(file);
    assertTrue(r.ok, 'import should succeed: ' + (r.message || ''));
    assertEqual(fresh.getRestTimer(), { enabled: true, seconds: 180 });
  });

  test('rest timer: a backup made before it existed (or with no setting saved) still imports, and the default applies', () => {
    const file = JSON.parse(JSON.stringify(withRest().exportBackup()));
    delete file.data.restTimer;
    const target = withRest();
    assertTrue(target.importBackup(JSON.stringify(file)).ok, 'old backups must still import');
    assertEqual(target.getRestTimer(), { enabled: false, seconds: 90 });
    file.data.restTimer = null;
    assertTrue(mk().importBackup(JSON.stringify(file)).ok, 'a null setting imports');
  });

  test('rest timer: a damaged setting in a backup is rejected and changes nothing', () => {
    [{ enabled: true, seconds: 45 }, { enabled: 'on', seconds: 60 }, 'on', [], { enabled: true }].forEach((bad) => {
      const file = JSON.parse(JSON.stringify(withRest().exportBackup()));
      file.data.restTimer = bad;
      const target = mk();
      target.saveRestTimer({ enabled: true, seconds: 30 });
      const r = target.importBackup(JSON.stringify(file));
      assertTrue(r.ok === false, 'damaged setting rejected: ' + JSON.stringify(bad));
      assertTrue(/restTimer/.test(r.message), 'the message names the section');
      assertEqual(target.getRestTimer(), { enabled: true, seconds: 30 });
    });
  });
})();
