/* Everything we tell Claude when building a plan lives in THIS file, so it can be read and tuned in one place.
   - system: the standing instructions (what a good plan is, units, caution, output format).
   - planSchema: the JSON shape Claude must answer in (sent as a structured-output schema; the app validates again).
   - userMessage(...): the per-request message made from the Profile, recent results, an optional note and optional feedback.
   Weights are POUNDS everywhere. The app shows the person the exact user message before it is sent. */
window.GymLog = window.GymLog || {};
GymLog.assistantPrompts = (function () {
  const system = [
    'You are a strength coach building a Workout Plan for one person, who will follow it in a gym logging app.',
    '',
    'Build the plan from the person\'s Profile below. Rules:',
    '- Respect their injuries and limitations: leave out or substitute any Exercise that could aggravate them.',
    '- Use only equipment they say they have. If none is listed, assume a typical gym.',
    '- Match their training frequency: one Workout Day per training day in a week (for "every other day", use 3 or 4 days). Never more than 7 days.',
    '- Fit their time per workout: about 5 to 6 Exercises for 45 minutes, fewer if the time is shorter. Never more than 12 Exercises in a day.',
    '- Every Exercise has a type. "weighted" (the default) is lifted with added weight: give "sets", "reps" and "weight" in pounds. "bodyweight" is reps with no added load (push-ups, pull-ups, dips): give "sets" and "reps" and NO weight. "timed" is a hold measured in time (plank, wall sit, dead hang): give "sets" and "seconds" (a whole number from 1 to 600) and NO reps and NO weight. Use "timed" for holds and "bodyweight" for no-load rep Exercises; otherwise leave type out or use "weighted".',
    '- Be conservative with starting weights. If the person is returning after time off, out of shape, older, or a beginner, start light with weights they can move with clean form and plenty of reps in reserve; they will add weight as they go. Lighter is the safer mistake.',
    '- If recent results are given, base the starting weights on what they actually lifted, not on guesses.',
    '- Your weights are suggestions only, not prescriptions. All weights are in pounds. Do not use kilograms.',
    '- Use common Exercise names (for example "Bench Press", "Lat Pulldown") and keep each name the same wherever it appears.',
    '',
    'Answer with ONLY the plan as JSON that matches the required schema: a "days" list, each day with a "name" and its "exercises", each Exercise with "name", "sets" and the fields for its type: "reps" and "weight" (pounds) for weighted, "reps" for bodyweight, "seconds" for timed, plus "type" when it is not weighted. No other text.',
  ].join('\n');

  const planSchema = {
    type: 'object',
    properties: {
      days: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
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
          required: ['name', 'exercises'],
          additionalProperties: false,
        },
      },
    },
    required: ['days'],
    additionalProperties: false,
  };

  const frequency = (f) => (!f ? null : f.kind === 'everyOtherDay' ? 'every other day' : f.days + ' days a week');

  function profileLines(p) {
    const b = p.background || {};
    const rows = [
      ['Age', p.age], ['Weight', p.weightLb == null ? null : p.weightLb + ' lb'], ['Height', p.heightIn == null ? null : p.heightIn + ' in'],
      ['Sex', p.sex], ['Goal', p.goal], ['Training frequency', frequency(p.trainingFrequency)],
      ['Time per workout', p.timePerWorkoutMin == null ? null : p.timePerWorkoutMin + ' minutes'],
      ['Equipment', p.equipment && p.equipment.length ? p.equipment.join(', ') : null],
      ['Injuries / limitations', p.injuries], ['Experience', b.experience],
      ['Years trained', b.yearsTrained], ['Last trained regularly', b.lastTrainedRegularly],
      ['Current condition', b.currentCondition], ['Training history', b.history],
    ];
    return rows.filter((r) => r[1] !== null && r[1] !== undefined && r[1] !== '').map((r) => r[0] + ': ' + r[1]);
  }

  // recent: [{ date: 'YYYY-MM-DD', dayName, exercises: [{ name, type?, weight?, reps?, seconds? }] }] newest first, or empty.
  // previous: the plan the person is commenting on (Regenerate), or null.
  function userMessage({ profile, recent, note, feedback, previous }) {
    const out = ['Profile:'];
    const lines = profileLines(profile);
    out.push(lines.length ? lines.join('\n') : '(Profile not filled in. Use sensible, conservative defaults for a general-fitness beginner.)');
    if (recent && recent.length) {
      out.push('', 'Recent results (Best Set of each Exercise: heaviest weight in pounds, or most reps for bodyweight, or longest time in seconds for timed):');
      recent.forEach((s) => out.push(s.date + ' ' + s.dayName + ': ' + s.exercises.map(GymLog.exerciseTypes.recentText).join('; ')));
    }
    if (note) out.push('', 'Note from the person: ' + note);
    if (previous) {
      out.push('', 'The plan you proposed last time:');
      previous.days.forEach((d) => out.push(d.name + ': ' + d.exercises.map((e) => e.name + ' ' + GymLog.exerciseTypes.promptTarget(e)).join('; ')));
    }
    if (feedback) out.push('', 'Feedback on that plan, please change it accordingly: ' + feedback);
    return out.join('\n');
  }

  return { system, planSchema, userMessage };
})();
