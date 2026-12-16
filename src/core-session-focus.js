/* Core module: which Exercise of the active Session is "current" (the one the Session screen shows expanded).
   getCurrentExerciseId({ preferredId, advanceIfDone }) -> exerciseId or null (no active Session / nothing to show).
   A preferred Exercise (last logged or tapped) stays current unless it is skipped or missing. With advanceIfDone it
   moves on once its Sets are complete (Sets logged >= Target sets), to the next Exercise with Sets remaining, wrapping
   round to earlier ones. Skipped Exercises are never current. Nothing is stored: expanded state is UI-only. */
(function () {
  GymLog.registerCoreModule('sessionFocus', (ctx) => ({
    getCurrentExerciseId({ preferredId, advanceIfDone } = {}) {
      const s = ctx.api.getActiveSession();
      if (!s) return null;
      const list = s.exercises;
      const live = list.filter((x) => !x.skipped);
      if (!live.length) return null;
      const complete = (x) => x.sets.length >= x.target.sets;
      const pi = live.findIndex((x) => x.exerciseId === preferredId);
      if (pi >= 0 && !(advanceIfDone && complete(live[pi]))) return live[pi].exerciseId;
      const order = live.slice(pi + 1).concat(live.slice(0, Math.max(pi, 0)));
      const next = order.find((x) => !complete(x));
      if (next) return next.exerciseId;
      return (pi >= 0 ? live[pi] : live[live.length - 1]).exerciseId;
    },
  }));
})();
