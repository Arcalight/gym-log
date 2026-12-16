/* Core module: the no-key fallback. "Copy my context" makes plain text for any chat AI; "Paste plan" takes the AI's reply.
   Validation and the pending plan are the SAME as Build my plan (core-assistant.js, shared through ctx), so Accept / Cancel / Undo are identical.
   Must be loaded after core-assistant.js. */
(function () {
  // Every top-level {...} object in the text that parses as JSON (never eval). String-aware, so braces inside names are fine.
  function jsonObjects(text) {
    const found = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '{') continue;
      let depth = 0, inString = false, escaped = false;
      for (let j = i; j < text.length; j++) {
        const c = text[j];
        if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
        if (c === '"') inString = true;
        else if (c === '{') depth++;
        else if (c === '}' && --depth === 0) {
          try { found.push(JSON.parse(text.slice(i, j + 1))); i = j; } catch (e) { /* not JSON: keep scanning inside it */ }
          break;
        }
      }
    }
    return found;
  }

  // Added wording for chat AIs (there is no structured-output schema in a chat window). The instructions, the Profile and the
  // schema come from assistant-prompts.js / core-assistant.js; nothing from there is reworded or duplicated here.
  const EXAMPLE = { days: [{ name: 'Day A', exercises: [
    { name: 'Goblet Squat', sets: 3, reps: 10, weight: 35 },
    { name: 'Push-Up', type: 'bodyweight', sets: 3, reps: 8 },
    { name: 'Plank', type: 'timed', sets: 3, seconds: 30 },
  ] }] };
  const chatFormat = () => [
    'HOW TO ANSWER',
    'I will paste your reply straight into an app, so reply with JSON only: no greeting, no explanation, no markdown, nothing before or after the JSON.',
    'All weights are in pounds, never kilograms.',
    'Exercise types: leave "type" out (or "weighted") for an Exercise with added weight: "sets", "reps", "weight". Use "bodyweight" for reps with no added load: "sets", "reps", no weight. Use "timed" for holds: "sets" and "seconds" (1 to 600), no reps, no weight.',
    'The JSON must follow this JSON Schema exactly:',
    JSON.stringify(GymLog.assistantPrompts.planSchema),
    '',
    'Example reply:',
    JSON.stringify(EXAMPLE),
  ].join('\n');

  const currentPlanLines = (plan) => plan.days.filter((d) => d.exercises.length)
    .map((d) => d.name + ': ' + d.exercises.map((e) => e.name + ' ' + GymLog.exerciseTypes.promptTarget(e)).join('; '));

  const EMPTY = 'Nothing was pasted. Paste the whole reply from your AI, then try again.';
  const MESSAGES = {
    'no-plan': 'No plan found in what you pasted. Copy the AI\'s whole reply, including the part in curly braces { }, and paste it again.',
    unreadable: 'A plan was found but it could not be read, so nothing was changed. The reply may have been cut off: ask the AI to send the whole plan again, as JSON only.',
  };
  const fail = (kind, message) => ({ status: 'error', kind, message: message || MESSAGES[kind] });

  GymLog.registerCoreModule('assistant-paste', (ctx) => ({
    // Plain text for the clipboard: the same instructions and request as Build my plan, plus the reply format and the current plan.
    copyMyContext(opts) {
      const req = ctx.planRequest(opts);
      const plan = currentPlanLines(ctx.getPlan());
      const text = [GymLog.assistantPrompts.system, chatFormat(), req.text, plan.length ? 'My current plan (you may build on it or replace it):\n' + plan.join('\n') : null].filter(Boolean).join('\n\n');
      return { text, includesRecentResults: req.includesRecentResults };
    },
    pastePlan(text) {
      const s = String(text == null ? '' : text);
      if (!s.trim()) return fail('no-plan', EMPTY);
      const objects = jsonObjects(s);
      if (!objects.length) return fail(s.includes('{') ? 'unreadable' : 'no-plan');
      const raw = objects.find((o) => o && Array.isArray(o.days)) || objects[0];
      const r = ctx.proposeFromObject(raw);
      return r.problem ? fail('invalid', r.problem + ' Nothing was changed. Ask the AI to fix it, or copy the context and try again.') : { status: 'ok', proposal: r.proposal };
    },
  }));
})();
