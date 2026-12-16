/* Core module: the timer settings: Rest timer (on/off and length) and Countdown beeps (on/off), stored on the phone and included in backups.
   Only the setting lives here; the countdown itself is UI-side (src/countdown.js, driven by src/ui/hold-timer.js). */
(function () {
  const KEY = 'restTimer';
  const LENGTHS = [30, 60, 90, 120, 180];
  const DEFAULT = { enabled: false, seconds: 90 };

  const isValid = (s) => !!s && typeof s === 'object' && typeof s.enabled === 'boolean' && LENGTHS.includes(s.seconds);
  GymLog.restTimerSetting = { isValid }; // shared with the backup validator

  GymLog.registerCoreModule('timerSettings', (ctx) => ({
    getRestTimer() {
      const s = ctx.storage.read(KEY);
      return isValid(s) ? { enabled: s.enabled, seconds: s.seconds } : ctx.copy(DEFAULT); // anything unreadable or invalid in storage: the default
    },
    // Rejects anything but { enabled: true|false, seconds: 30|60|90|120|180 }; nothing is saved then.
    saveRestTimer(s) {
      if (!s || typeof s.enabled !== 'boolean') throw new Error('Rest timer: choose on or off');
      if (!isValid(s)) throw new Error('Rest timer: length must be one of ' + LENGTHS.join(', ') + ' seconds');
      ctx.storage.write(KEY, { enabled: s.enabled, seconds: s.seconds });
    },
    // Per-second beeps in the last 5 seconds of a countdown. On by default; the final beep and flash always play.
    getCountdownBeeps() {
      const v = ctx.storage.read('countdownBeeps');
      return typeof v === 'boolean' ? v : true;
    },
    saveCountdownBeeps(on) {
      if (typeof on !== 'boolean') throw new Error('Countdown beeps: choose on or off');
      ctx.storage.write('countdownBeeps', on);
    },
    restTimerLengths: () => LENGTHS.slice(),
  }));
})();
