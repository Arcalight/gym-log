/* Core module: Finish, Session Summary, Personal Records, History.
   Reads/writes the same 'sessions' list as core-sessions.js. Finishing sets status 'finished' and finishedAt;
   the Session operations there only touch the active Session, so a finished Session is locked.
   Volume = weight x reps summed over Sets. Personal Record = an Exercise's heaviest weight (at one or more reps)
   strictly beating every earlier finished Session; an Exercise with no earlier finished Sets has nothing to beat,
   so it has no record. A best single-Set Volume that is beaten is reported separately.
   Exercises are matched by exerciseId, never by name. "Earlier" = earlier in the stored list (oldest first). */
(function () {
  const KEY = 'sessions';
  const vol = (s) => s.weight * s.reps;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const sessionVolume = (s) => sum(s.exercises.map((e) => sum(e.sets.map(vol))));

  GymLog.registerCoreModule('summary', (ctx) => {
    const load = () => ctx.storage.read(KEY) || [];

    // Best weight and best single-Set Volume for an Exercise across the given Sessions (finished only).
    function bests(sessions, exerciseId) {
      let weight = null, volume = null;
      sessions.forEach((s) => {
        if (s.status !== 'finished') return;
        s.exercises.forEach((e) => {
          if (e.exerciseId !== exerciseId) return;
          e.sets.forEach((t) => {
            if (weight === null || t.weight > weight) weight = t.weight;
            if (volume === null || vol(t) > volume) volume = vol(t);
          });
        });
      });
      return { weight, volume };
    }

    function summarize(list, idx) {
      const s = list[idx];
      const earlier = list.slice(0, idx);
      const done = s.exercises.filter((e) => e.sets.length);
      const personalRecords = [], bestSetVolumes = [], recordSets = {};
      s.exercises.forEach((e) => {
        const prev = bests(earlier, e.exerciseId);
        let runMax = -Infinity;
        recordSets[e.exerciseId] = e.sets.map((t) => {
          const isRecord = prev.weight !== null && t.weight > prev.weight && t.weight > runMax;
          runMax = Math.max(runMax, t.weight);
          return isRecord;
        });
        if (!e.sets.length) return;
        const top = Math.max.apply(null, e.sets.map((t) => t.weight));
        if (prev.weight !== null && top > prev.weight) {
          const reps = Math.max.apply(null, e.sets.filter((t) => t.weight === top).map((t) => t.reps));
          personalRecords.push({ exerciseId: e.exerciseId, name: e.name, weight: top, reps, previousBest: prev.weight });
        }
        const best = e.sets.reduce((b, t) => (vol(t) > vol(b) ? t : b));
        if (prev.volume !== null && vol(best) > prev.volume) {
          bestSetVolumes.push({ exerciseId: e.exerciseId, name: e.name, volume: vol(best), weight: best.weight, reps: best.reps, previousBest: prev.volume });
        }
      });
      let comparison = null;
      for (let i = idx - 1; i >= 0; i--) {
        if (list[i].status === 'finished' && list[i].dayId === s.dayId) {
          const previousVolume = sessionVolume(list[i]);
          comparison = { previousSessionId: list[i].id, previousVolume, difference: sessionVolume(s) - previousVolume };
          break;
        }
      }
      const finishedAt = s.status === 'finished' ? s.finishedAt : null;
      return {
        sessionId: s.id, status: s.status, dayId: s.dayId, dayName: s.dayName, startedAt: s.startedAt, finishedAt,
        durationMs: (finishedAt === null ? Date.now() : finishedAt) - s.startedAt,
        exercisesDone: done.length, totalSets: sum(done.map((e) => e.sets.length)), volume: sessionVolume(s),
        comparison, personalRecords, bestSetVolumes, recordSets, note: s.note || '',
      };
    }

    function summaryOf(sessionId) {
      const list = load();
      const idx = list.findIndex((s) => s.id === sessionId);
      if (idx < 0) throw new Error('Unknown Session');
      return summarize(list, idx);
    }

    return {
      finishSession(note) {
        const list = load();
        const idx = list.findIndex((s) => s.status === 'active');
        if (idx < 0) throw new Error('No active Session');
        list[idx].status = 'finished';
        list[idx].finishedAt = Date.now();
        list[idx].note = typeof note === 'string' ? note.trim() : '';
        ctx.storage.write(KEY, list);
        return summarize(list, idx);
      },
      getSessionSummary: summaryOf,
      setSessionNote(sessionId, note) {
        const list = load();
        const s = list.find((x) => x.id === sessionId);
        if (!s) throw new Error('Unknown Session');
        s.note = String(note || '').trim();
        ctx.storage.write(KEY, list);
        return summaryOf(sessionId);
      },
      // Finished Sessions, newest first, as summaries.
      listFinishedSessions() {
        const list = load();
        return list.map((s, i) => (s.status === 'finished' ? summarize(list, i) : null)).filter(Boolean).reverse();
      },
      // Heaviest Set of an Exercise in each finished Session that has Sets for it, oldest first.
      getExerciseHistory(exerciseId) {
        const out = [];
        load().forEach((s) => {
          if (s.status !== 'finished') return;
          const e = s.exercises.find((x) => x.exerciseId === exerciseId);
          if (!e || !e.sets.length) return;
          const top = Math.max.apply(null, e.sets.map((t) => t.weight));
          const reps = Math.max.apply(null, e.sets.filter((t) => t.weight === top).map((t) => t.reps));
          out.push({ sessionId: s.id, finishedAt: s.finishedAt, weight: top, reps });
        });
        return out;
      },
      // Exercises that have at least one logged Set in a finished Session (latest name wins).
      getHistoryExercises() {
        const map = {};
        load().forEach((s) => {
          if (s.status !== 'finished') return;
          s.exercises.forEach((e) => { if (e.sets.length) map[e.exerciseId] = { exerciseId: e.exerciseId, name: e.name }; });
        });
        return Object.keys(map).map((k) => map[k]);
      },
    };
  });
})();
