/* The app's single timer: one in-memory countdown shared by the Session screen and the in-progress banner. It serves the
   Hold timer (tied to an Exercise) and the optional Rest timer (tied to the Session); only one of them exists at a time.
   The file keeps its name but is the single app timer for both Hold and Rest. Priority rules: starting a Hold cancels a running or
   finished Rest; a Rest never starts while a Hold exists.
   Never stored or backed up; a reload drops it (docs/adr/0002). The countdown maths lives in GymLog.createCountdown;
   this file only keeps which Exercise it belongs to and drives refreshes (250 ms while visible, and on visibilitychange). */
GymLog.ui.holdTimer = (function () {
  const A = GymLog.ui.timerAlerts;
  const cd = GymLog.createCountdown();
  let hold = null, rest = null, handle = null, silent = false;
  let beepsOn = () => true;                            // set by main.js from the Countdown beeps setting (read live on each refresh)
  const listeners = [];
  const emit = (kind) => listeners.forEach((fn) => fn(kind)); // 'tick': numbers changed; 'phase': running -> done/stopped/dropped
  const stopRefresh = () => { clearInterval(handle); handle = null; };
  const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

  cd.onDone(() => { stopRefresh(); A.releaseScreen(); if (!silent) A.finish(); emit('phase'); });

  function refresh(quietly) { // quietly: the end passed while the page was hidden; show Done but do not alert late
    if (!(hold || rest) || (hold && hold.phase === 'stopped')) return;
    silent = !!quietly; cd.tick(); silent = false;
    const mark = cd.dueMark();                         // always consumed, so a late look never replays missed marks
    if (mark !== null && !quietly && beepsOn()) A.tick();
    if (cd.state() === 'running') emit('tick');
  }
  document.addEventListener('visibilitychange', () => {
    if (!(hold || rest) || document.visibilityState !== 'visible') return;
    refresh(true);
    if (cd.state() === 'running') A.refreshScreenHold();
  });

  return {
    onChange: (fn) => listeners.push(fn),
    setBeepsProvider(fn) { beepsOn = () => { try { return fn() !== false; } catch (e) { return true; } }; },
    get: () => hold,                                       // { exerciseId, sessionId, seconds, elapsed } or null
    phase: () => !hold ? null : hold.phase === 'stopped' ? 'stopped' : cd.isDone() ? 'done' : 'running',
    clock: () => clock(cd.remaining()),
    // Seconds to log for the Set: the full duration when finished, the elapsed seconds when stopped early.
    logSeconds() { const p = this.phase(); return p === 'done' ? hold.seconds : p === 'stopped' ? hold.elapsed : 0; },
    // Rest timer: get() is { sessionId, seconds } or null; never logs anything.
    rest: () => rest,
    restPhase: () => !rest ? null : cd.isDone() ? 'done' : 'running',
    startRest(sessionId, seconds) {
      if (hold) return false;                              // the Hold timer has priority
      A.prime();
      cd.stop(); stopRefresh();                            // logging another Set restarts a running (or finished) rest
      rest = { sessionId, seconds };
      cd.start(seconds);
      A.holdScreen();
      handle = setInterval(() => refresh(false), 250);
      emit('phase');
      return true;
    },
    dismissRest() { if (rest) { cd.stop(); rest = null; stopRefresh(); A.releaseScreen(); emit('phase'); } },
    start(exerciseId, sessionId, seconds) {
      if (hold) return false;                              // only one timer at a time
      if (rest) { cd.stop(); rest = null; stopRefresh(); } // a Hold timer cancels a running Rest
      A.prime();                                           // inside the tap, so iOS allows the beep later
      hold = { exerciseId, sessionId, seconds, elapsed: 0, phase: 'running' };
      cd.start(seconds);
      A.holdScreen();
      handle = setInterval(() => refresh(false), 250);
      emit('phase');
      return true;
    },
    stop() {                                               // early stop: keep the elapsed seconds to log, or drop if under 1 s
      if (this.phase() !== 'running') return;
      hold.elapsed = cd.stop(); hold.phase = 'stopped';
      stopRefresh(); A.releaseScreen();
      if (hold.elapsed < 1) hold = null;
      emit('phase');
    },
    drop(noEmit) {
      if (!hold && !rest) return;
      cd.stop(); hold = null; rest = null; stopRefresh(); A.releaseScreen();
      if (!noEmit) emit('phase');
    },
  };
})();
