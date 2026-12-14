/* Profile and Settings through the core's public operations, in-memory storage. */
const newProfileCore = (storage) => GymLog.createCore({ storage: storage || GymLog.createMemoryStorage() });

test('a new person has an empty Profile: every field optional', () => {
  const p = newProfileCore().getProfile();
  assertEqual(p.age, null);
  assertEqual(p.sex, null);
  assertEqual(p.trainingFrequency, null);
  assertEqual(p.equipment, []);
  assertEqual(p.background.experience, null);
});

test('saving part of the Profile keeps the other fields', () => {
  const core = newProfileCore();
  core.saveProfile({ age: 34, weightLb: 180 });
  core.saveProfile({ heightIn: 70, goal: 'Build muscle' });
  const p = core.getProfile();
  assertEqual([p.age, p.weightLb, p.heightIn, p.goal], [34, 180, 70, 'Build muscle']);
});

test('the Profile is still there when the core is re-created on the same storage', () => {
  const storage = GymLog.createMemoryStorage();
  newProfileCore(storage).saveProfile({
    sex: 'female', timePerWorkoutMin: 45, equipment: ['barbell', 'dumbbells'], injuries: 'Left knee',
    background: { experience: 'intermediate', yearsTrained: 3, lastTrainedRegularly: '2024-05', currentCondition: 'Rusty', history: 'Lifted in college' },
  });
  const p = newProfileCore(storage).getProfile();
  assertEqual([p.sex, p.timePerWorkoutMin, p.equipment, p.injuries], ['female', 45, ['barbell', 'dumbbells'], 'Left knee']);
  assertEqual(p.background, { experience: 'intermediate', yearsTrained: 3, lastTrainedRegularly: '2024-05', currentCondition: 'Rusty', history: 'Lifted in college' });
});

test('saving part of the background keeps the rest of the background', () => {
  const core = newProfileCore();
  core.saveProfile({ background: { yearsTrained: 2, history: 'x' } });
  core.saveProfile({ background: { experience: 'beginner' } });
  const b = core.getProfile().background;
  assertEqual([b.yearsTrained, b.history, b.experience], [2, 'x', 'beginner']);
});

test('a field can be cleared back to nothing', () => {
  const core = newProfileCore();
  core.saveProfile({ age: 40, goal: 'Strength' });
  core.saveProfile({ age: null, goal: '' });
  const p = core.getProfile();
  assertEqual([p.age, p.goal], [null, null]);
});

test('training frequency offers 2 to 5 days a week and every other day', () => {
  const core = newProfileCore();
  assertEqual(core.trainingFrequencyOptions(), [
    { kind: 'daysPerWeek', days: 2 }, { kind: 'daysPerWeek', days: 3 }, { kind: 'daysPerWeek', days: 4 },
    { kind: 'daysPerWeek', days: 5 }, { kind: 'everyOtherDay' },
  ]);
  core.saveProfile({ trainingFrequency: { kind: 'daysPerWeek', days: 4 } });
  assertEqual(core.getProfile().trainingFrequency, { kind: 'daysPerWeek', days: 4 });
  core.saveProfile({ trainingFrequency: { kind: 'everyOtherDay' } });
  assertEqual(core.getProfile().trainingFrequency, { kind: 'everyOtherDay' });
});

test('a training frequency outside the offered options is refused', () => {
  const core = newProfileCore();
  let threw = false;
  try { core.saveProfile({ trainingFrequency: { kind: 'daysPerWeek', days: 7 } }); } catch (e) { threw = true; }
  assertTrue(threw, 'expected refusal');
  assertEqual(core.getProfile().trainingFrequency, null);
});

test('changing a returned Profile does not change the stored Profile', () => {
  const core = newProfileCore();
  core.saveProfile({ equipment: ['barbell'] });
  core.getProfile().equipment.push('hacked');
  assertEqual(core.getProfile().equipment, ['barbell']);
});

test('the Claude model defaults to Sonnet 5.5 and can be switched to Haiku 5.5 or Opus 5.5', () => {
  const core = newProfileCore();
  assertEqual(core.getModel(), 'sonnet-5.5');
  assertEqual(core.modelOptions().map((m) => m.label), ['Sonnet 5.5', 'Haiku 5.5', 'Opus 5.5']);
  core.setModel('opus-5.5');
  assertEqual(core.getModel(), 'opus-5.5');
  let threw = false;
  try { core.setModel('gpt'); } catch (e) { threw = true; }
  assertTrue(threw, 'unknown model refused');
});

test('the API key is stored on its own, apart from the Profile and model', () => {
  const storage = GymLog.createMemoryStorage();
  const core = newProfileCore(storage);
  assertEqual(core.getApiKey(), null);
  core.setApiKey('sk-test-FAKE-1234');
  core.saveProfile({ age: 30 });
  core.setModel('haiku-5.5');
  assertEqual(newProfileCore(storage).getApiKey(), 'sk-test-FAKE-1234');
  assertTrue(JSON.stringify(core.getProfile()).indexOf('FAKE') < 0, 'key not in Profile');
  assertTrue(JSON.stringify(core.getModel()).indexOf('FAKE') < 0, 'key not in model');
  core.setApiKey('');
  assertEqual(core.getApiKey(), null);
});

test('the masked key shows only the last four characters', () => {
  const core = newProfileCore();
  assertEqual(core.getMaskedApiKey(), null);
  core.setApiKey('sk-test-FAKE-1234');
  assertEqual(core.getMaskedApiKey(), '\u2022\u2022\u2022\u20221234');
});
