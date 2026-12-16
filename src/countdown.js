/* Countdown: a pure timer computed from an end timestamp, so it stays correct after the page was hidden.
   The clock is injected (now() in ms). Knows nothing about Sets, Exercises or the DOM; reused by the Hold timer and the Rest timer. */
window.GymLog = window.GymLog || {};
GymLog.createCountdown = function (opts) {
  const now = (opts && opts.now) || Date.now;
  let startedAt = null, endAt = null, duration = 0, fired = false;
  const hooks = [];

  const remaining = () => Math.max(0, Math.ceil((endAt - now()) / 1000));
  const state = () => startedAt === null ? 'idle' : now() >= endAt ? 'done' : 'running';

  return {
    start(seconds) { if (state() === 'running') return; duration = seconds; startedAt = now(); endAt = startedAt + seconds * 1000; fired = false; },
    onDone: (fn) => hooks.push(fn),
    // Call this on every refresh: fires the done hooks once when the end has been reached.
    tick() { if (state() === 'done' && !fired) { fired = true; hooks.forEach((h) => h(duration)); } },
    remaining: () => startedAt === null ? 0 : remaining(),
    state,
    duration: () => duration,
    // Ends the countdown and returns the whole seconds that elapsed (0 if under a second or nothing was running).
    stop() {
      if (startedAt === null) return 0;
      const el = Math.min(duration, Math.round((Math.min(now(), endAt) - startedAt) / 1000));
      startedAt = endAt = null;
      return el;
    },
    isDone: () => state() === 'done',
  };
};
