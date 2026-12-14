/* Disclosure (story 16): what the background guide request sends. Through the core's public operations,
   in-memory storage, fake assistant. No network. */
(function () {
  test('the batched guide request sends only Exercise names: no Profile text, no key, no Session data', async () => {
    const storage = GymLog.createMemoryStorage();
    const calls = [];
    const core = GymLog.createCore({ storage, assistant: { async complete(req) { calls.push(req); return JSON.stringify({ guides: [] }); } } });
    core.setApiKey('sk-ant-fake-key-1234');
    core.saveProfile({ age: 47, weightLb: 183, injuries: 'Fake left knee injury', goal: 'Fake goal text', equipment: ['Fake kettlebell'], background: { history: 'Fake history text' } });
    await core.requestMissingGuides(['Seated Row', 'Goblet Squat']);
    assertEqual(calls.length, 1);
    const sent = calls[0];
    assertTrue(sent.user.indexOf('- Seated Row') >= 0 && sent.user.indexOf('- Goblet Squat') >= 0, 'names are sent');
    const everything = sent.system + '\n' + sent.user + '\n' + JSON.stringify(sent.schema);
    ['Fake left knee injury', 'Fake goal text', 'Fake kettlebell', 'Fake history text', '47', '183'].forEach((t) =>
      assertTrue(everything.indexOf(t) < 0, 'not sent: ' + t));
    assertTrue(sent.user.replace(/- Seated Row|- Goblet Squat/g, '').indexOf('Fake') < 0);
    assertEqual(Object.keys(sent).sort(), ['apiKey', 'model', 'schema', 'system', 'user']);
  });

  test('one plain sentence says Exercise names go to Claude, and nothing else', () => {
    const d = GymLog.guidePrompts.disclosure;
    assertTrue(typeof d === 'string' && /Exercise names/.test(d) && /Claude/.test(d) && /No other personal details/.test(d), d);
  });
})();
