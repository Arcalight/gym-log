/* Everything we tell Claude when adjusting ONE Workout Day lives in THIS file (the Build-my-plan prompts are in assistant-prompts.js).
   - system: standing instructions. - schema: the JSON shape Claude must answer in (the app validates again).
   - quick: the one-tap reasons shown as chips; `text` is what is sent for each.
   - userMessage(...): Profile + recent results (reusing the Build-my-plan builder) plus the day being adjusted and what the person said.
   Weights are POUNDS everywhere. The person sees the exact user message before it is sent. */
window.GymLog = window.GymLog || {};
GymLog.assistantPromptsAdjust = (function () {
  const system = [
    'You are a strength coach adjusting ONE Workout Day for one person who is in a gym logging app.',
    '',
    'You are given the person\'s Profile, the Workout Day as it is now, and what they need changed. Rules:',
    '- Change only what the request calls for; keep everything else as it is, including Exercise names.',
    '- Respect injuries and limitations. If something hurts, remove or substitute any Exercise that could aggravate it.',
    '- If they are short on time, cut Exercises or sets, keeping the most important ones. If equipment is busy, substitute an Exercise that trains the same muscles with other equipment. If they are tired, lower the weights and volume.',
    '- Exercises marked as already done in this Session will stay in the Session whatever you answer: do not change their Targets and do not repeat them.',
    '- Every Exercise has a type. "weighted" (the default) has "sets", "reps" and "weight" in pounds. "bodyweight" (push-ups, pull-ups, dips) has "sets" and "reps" and NO weight. "timed" (plank, wall sit, dead hang) has "sets" and "seconds" (a whole number from 1 to 600) and NO reps and NO weight. Keep an Exercise\'s type as it is unless the request calls for changing it; use "timed" for holds and "bodyweight" for no-load rep Exercises.',
    '- Never more than 12 Exercises, no Exercise twice, all weights in pounds, never kilograms.',
    '- Be conservative with weights. For an Exercise with no history, start light with plenty of reps in reserve; the person edits weights later. Your weights are suggestions only.',
    '- If recent results are given, base weights for known Exercises on what they actually lifted.',
    '',
    'Answer with ONLY the revised day as JSON that matches the required schema: an "exercises" list, each with "name", "sets" and the fields for its type ("reps" and "weight" in pounds for weighted, "reps" for bodyweight, "seconds" for timed), plus "type" when it is not weighted. No other text.',
  ].join('\n');

  const schema = {
    type: 'object',
    properties: {
      exercises: {
        type: 'array',
        items: {
          type: 'object',
          // type, reps, weight and seconds are optional: no type means weighted; the app checks which fields each type needs.
          properties: {
            name: { type: 'string' }, type: { type: 'string', enum: ['weighted', 'bodyweight', 'timed'] }, sets: { type: 'integer' },
            reps: { type: 'integer' }, weight: { type: 'number' }, seconds: { type: 'integer' },
          },
          required: ['name', 'sets'],
          additionalProperties: false,
        },
      },
    },
    required: ['exercises'],
    additionalProperties: false,
  };

  const quick = [
    { id: 'shoulder', label: 'Shoulder hurts', text: 'My shoulder hurts. Leave out or replace anything that loads or stresses the shoulder.' },
    { id: 'time', label: 'Short on time', text: 'I am short on time today. Make this workout much shorter, keeping the most important Exercises.' },
    { id: 'busy', label: 'Equipment busy', text: 'Some equipment is busy. Replace Exercises that need the busiest equipment with ones that use free weights or something simpler.' },
    { id: 'tired', label: 'Feeling tired', text: 'I am feeling tired today. Lower the weights and the volume so the workout is easier.' },
  ];

  const line = (e) => e.name + ' ' + GymLog.exerciseTypes.promptTarget(e);

  // base: [{ name, type?, sets, reps?, weight?, seconds?, done? }] where done is the number of Sets already logged in an active Session.
  function userMessage({ profile, recent, dayName, base, inSession, quickIds, note }) {
    const out = [GymLog.assistantPrompts.userMessage({ profile, recent, note: '', feedback: '', previous: null })];
    out.push('', (inSession ? 'The Workout Day being done right now (a Session is in progress): ' : 'The Workout Day to adjust: ') + dayName);
    base.forEach((e) => out.push(line(e) + (e.done ? ' (already done in this Session: ' + e.done + (e.done === 1 ? ' Set' : ' Sets') + ', it stays)' : '')));
    const reasons = quick.filter((q) => (quickIds || []).indexOf(q.id) >= 0).map((q) => q.text);
    if (note) reasons.push(note);
    out.push('', 'What I need: ' + (reasons.length ? reasons.join(' ') : '(nothing specific; use your judgement)'));
    return out.join('\n');
  }

  return { system, schema, quick, userMessage };
})();
