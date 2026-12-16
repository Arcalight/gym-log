/* Timer alerts: the device-facing glue for a finished countdown (flash, beep, vibrate) and the screen wake lock.
   UI-only and thin; cannot be unit-tested. Every call is wrapped so a failure is silent and never breaks the countdown.
   Alerts only happen while the app is open (docs/adr/0002). One beep at zero, nothing else audible. */
GymLog.ui.timerAlerts = (function () {
  let audio = null, lock = null, wanted = false;
  const quiet = (fn) => { try { const r = fn(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* silent by design */ } };

  // Call from inside the Start tap so iOS lets the later beep play.
  function prime() {
    quiet(() => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audio) audio = new AC();
      return audio.resume();
    });
  }
  function beep() {
    quiet(() => {
      if (!audio) return;
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain); gain.connect(audio.destination);
      osc.start(t); osc.stop(t + 0.65);
    });
  }
  function flash() {
    quiet(() => {
      const o = document.createElement('div');
      o.className = 'timer-flash'; o.setAttribute('aria-hidden', 'true');
      document.body.appendChild(o);
      setTimeout(() => o.remove(), 1200);
    });
  }
  const vibrate = () => quiet(() => navigator.vibrate && navigator.vibrate([200, 100, 200]));
  function finish() { flash(); beep(); vibrate(); }

  // Keep the screen on while a timer runs. Re-request after the page comes back (the browser drops it when hidden).
  function requestLock() {
    quiet(() => {
      if (!wanted || lock || !navigator.wakeLock) return;
      return navigator.wakeLock.request('screen').then((s) => {
        if (!wanted) { s.release().catch(() => {}); return; }
        lock = s;
        s.addEventListener('release', () => { if (lock === s) lock = null; });
      });
    });
  }
  function holdScreen() { wanted = true; requestLock(); }
  function releaseScreen() { wanted = false; quiet(() => { const s = lock; lock = null; return s && s.release(); }); }

  return { prime, finish, holdScreen, releaseScreen, refreshScreenHold: requestLock };
})();
