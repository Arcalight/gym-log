/* Everything we tell Claude when it writes Exercise Guides lives in THIS file.
   - system: the standing instructions. guideSchema / batchSchema: the JSON shapes Claude must answer in (the app validates again).
   - userMessage(names): the request, sent for one Exercise (opening it) or several (after a plan is accepted). */
window.GymLog = window.GymLog || {};
GymLog.guidePrompts = (function () {
  const system = [
    'You write short, accurate Exercise Guides for a gym logging app. The reader is a beginner who is standing in a gym.',
    'For each Exercise, write plain, friendly text in these parts:',
    '- equipment: what the equipment looks like, in one or two sentences, so the person can find it.',
    '- setup: how to set up and the starting position, in one or two sentences.',
    '- steps: 2 to 6 short steps in the order they are done.',
    '- mistakes: 1 to 4 common mistakes to avoid.',
    '- easier: one easier option or variation to try if this is too hard.',
    'Do not give medical advice. Use pounds if you mention weight. Answer with ONLY JSON that matches the required schema. No other text.',
  ].join('\n');

  const fields = {
    equipment: { type: 'string' }, setup: { type: 'string' }, easier: { type: 'string' },
    steps: { type: 'array', items: { type: 'string' } }, mistakes: { type: 'array', items: { type: 'string' } },
  };
  const required = ['equipment', 'setup', 'steps', 'mistakes', 'easier'];
  const guideSchema = { type: 'object', properties: fields, required, additionalProperties: false };
  const batchSchema = {
    type: 'object',
    properties: { guides: { type: 'array', items: { type: 'object', properties: Object.assign({ name: { type: 'string' } }, fields), required: ['name'].concat(required), additionalProperties: false } } },
    required: ['guides'], additionalProperties: false,
  };

  const userMessage = (names) => names.length === 1
    ? 'Write the Exercise Guide for: ' + names[0]
    : 'Write an Exercise Guide for each of these Exercises, using each name exactly as given in the "name" field:\n' + names.map((n) => '- ' + n).join('\n');

  // Shown to the person wherever Exercise names go to Claude for guides (plan preview before Accept, the guide sheet while Claude writes).
  const disclosure = 'Exercise names are sent to Claude to write how-to guides. No other personal details.';

  return { system, guideSchema, batchSchema, userMessage, disclosure };
})();
