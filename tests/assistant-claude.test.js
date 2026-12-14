/* The real Claude adapter, tested ONLY through an injected fetch fake: it checks the exact request the adapter builds
   and feeds it canned responses. Nothing here (or anywhere in the test suite) calls the real API. */
(function () {
  const SCHEMA = { type: 'object', properties: { days: { type: 'array' } }, required: ['days'] };
  const REQ = { apiKey: 'sk-ant-fake-key-1234', model: 'sonnet-5.5', system: 'SYSTEM TEXT', user: 'USER TEXT', schema: SCHEMA };
  const PLAN_TEXT = '{"days":[]}';

  // A fetch fake: records the call, answers with a canned HTTP response or fails.
  function fakeFetch(answer) {
    const calls = [];
    const f = async (url, init) => {
      calls.push({ url, init });
      const a = typeof answer === 'function' ? answer(url, init) : answer;
      if (a instanceof Error) throw a;
      return { ok: a.status >= 200 && a.status < 300, status: a.status, text: async () => (typeof a.body === 'string' ? a.body : JSON.stringify(a.body)) };
    };
    f.calls = calls;
    return f;
  }
  const ok = (content, extra) => ({ status: 200, body: Object.assign({ type: 'message', role: 'assistant', stop_reason: 'end_turn', content }, extra) });
  const textBlock = (t) => ({ type: 'text', text: t });
  const adapter = (f) => GymLog.createClaudeAssistant({ fetch: f });
  async function failureOf(f, req) {
    try { await adapter(f).complete(req || REQ); } catch (e) { return e; }
    return null;
  }

  test('claude adapter: sends one POST to the Messages API with the key and the browser-access headers', async () => {
    const f = fakeFetch(ok([textBlock(PLAN_TEXT)]));
    await adapter(f).complete(REQ);
    assertEqual(f.calls.length, 1);
    const { url, init } = f.calls[0];
    assertEqual(url, 'https://api.anthropic.com/v1/messages');
    assertEqual(init.method, 'POST');
    assertEqual(init.headers['x-api-key'], 'sk-ant-fake-key-1234');
    assertEqual(init.headers['anthropic-version'], '2026-10-21');
    assertEqual(init.headers['anthropic-dangerous-direct-browser-access'], 'true');
    assertEqual(init.headers['content-type'], 'application/json');
    assertEqual(init.credentials, 'omit', 'no cookies are sent');
  });

  test('claude adapter: the body carries the prompts, the plan schema as structured output, and none of the removed parameters', async () => {
    const f = fakeFetch(ok([textBlock(PLAN_TEXT)]));
    await adapter(f).complete(REQ);
    const body = JSON.parse(f.calls[0].init.body);
    assertEqual(body.model, 'claude-sonnet-5-5');
    assertEqual(body.system, 'SYSTEM TEXT');
    assertEqual(body.messages, [{ role: 'user', content: 'USER TEXT' }]);
    assertEqual(body.output_config, { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } });
    assertTrue(body.max_tokens >= 8000, 'room for thinking and the plan');
    ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice', 'tools', 'stream'].forEach((k) => assertTrue(!(k in body), k + ' must not be sent'));
    assertTrue(JSON.stringify(f.calls[0].init.headers).indexOf('USER TEXT') < 0);
  });

  test('claude adapter: the three Settings choices map to the current model ids', async () => {
    const ids = {};
    for (const m of ['sonnet-5.5', 'haiku-5.5', 'opus-5.5']) {
      const f = fakeFetch(ok([textBlock(PLAN_TEXT)]));
      await adapter(f).complete(Object.assign({}, REQ, { model: m }));
      ids[m] = JSON.parse(f.calls[0].init.body).model;
    }
    assertEqual(ids, { 'sonnet-5.5': 'claude-sonnet-5-5', 'haiku-5.5': 'claude-haiku-5-5', 'opus-5.5': 'claude-opus-5-5' });
  });

  test('claude adapter: Sonnet and Opus opt into the server-side refusal fallback; Haiku has none and sends no fallbacks', async () => {
    const sent = {};
    for (const m of ['sonnet-5.5', 'haiku-5.5', 'opus-5.5']) {
      const f = fakeFetch(ok([textBlock(PLAN_TEXT)]));
      await adapter(f).complete(Object.assign({}, REQ, { model: m }));
      sent[m] = [JSON.parse(f.calls[0].init.body).fallbacks || null, f.calls[0].init.headers['anthropic-beta'] || null];
    }
    assertEqual(sent, {
      'sonnet-5.5': ['default', 'server-side-fallback-2026-07-01'],
      'haiku-5.5': [null, null],
      'opus-5.5': ['default', 'server-side-fallback-2026-07-01'],
    });
  });

  test('claude adapter: an unknown model is refused before any request is made', async () => {
    const f = fakeFetch(ok([textBlock(PLAN_TEXT)]));
    const e = await failureOf(f, Object.assign({}, REQ, { model: 'gpt-9' }));
    assertTrue(e && e.kind === 'bad-response');
    assertEqual(f.calls.length, 0);
  });

  test('claude adapter: returns the reply text, skipping thinking and fallback blocks', async () => {
    const f = fakeFetch(ok([{ type: 'thinking', thinking: '' }, { type: 'fallback', from: { model: 'a' }, to: { model: 'b' } }, textBlock(PLAN_TEXT)]));
    assertEqual(await adapter(f).complete(REQ), PLAN_TEXT);
  });

  test('claude adapter: a refusal stop_reason fails with kind "refused" (checked before reading content)', async () => {
    const e = await failureOf(fakeFetch(ok([textBlock(PLAN_TEXT)], { stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' } })));
    assertEqual(e && e.kind, 'refused');
  });

  test('claude adapter: a reply cut off at max_tokens fails with kind "cut-off", never a half plan', async () => {
    const e = await failureOf(fakeFetch(ok([textBlock('{"days":[{"name":"A"')], { stop_reason: 'max_tokens' })));
    assertEqual(e && e.kind, 'cut-off');
  });

  test('claude adapter: HTTP errors map to kinds', async () => {
    const kinds = {};
    for (const status of [400, 401, 402, 403, 404, 429, 500, 502, 529]) {
      const e = await failureOf(fakeFetch({ status, body: { type: 'error', error: { type: 'x', message: 'detail ' + status } } }));
      kinds[status] = e && e.kind;
    }
    assertEqual(kinds, { 400: 'bad-response', 401: 'auth', 402: 'auth', 403: 'auth', 404: 'bad-response', 429: 'rate-limit', 500: 'server', 502: 'server', 529: 'server' });
  });

  test('claude adapter: an error message never contains the API key', async () => {
    const e = await failureOf(fakeFetch({ status: 401, body: 'bad key sk-ant-fake-key-1234 rejected' }));
    assertTrue(e.message.indexOf('sk-ant-fake-key-1234') < 0, e.message);
  });

  test('claude adapter: no network (fetch throws) fails with kind "network"', async () => {
    const e = await failureOf(fakeFetch(new TypeError('Failed to fetch')));
    assertEqual(e && e.kind, 'network');
  });

  test('claude adapter: a request that is aborted after the time limit fails with kind "network"', async () => {
    const f = fakeFetch((url, init) => { assertTrue(!!init.signal, 'an abort signal is passed'); return Object.assign(new Error('aborted'), { name: 'AbortError' }); });
    const e = await failureOf(f);
    assertEqual(e && e.kind, 'network');
  });

  test('claude adapter: malformed responses fail with kind "bad-response"', async () => {
    const cases = [
      { status: 200, body: 'this is not json' },
      { status: 200, body: { type: 'message', stop_reason: 'end_turn', content: [] } },
      { status: 200, body: { type: 'message', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }] } },
      { status: 200, body: { type: 'message', stop_reason: 'pause_turn', content: [textBlock(PLAN_TEXT)] } },
      { status: 200, body: { type: 'message' } },
    ];
    for (const c of cases) assertEqual((await failureOf(fakeFetch(c))).kind, 'bad-response', JSON.stringify(c.body));
  });

  test('claude adapter + core together: a canned good reply becomes a proposal; a canned refusal becomes a clear error', async () => {
    const plan = { days: [{ name: 'Full Body', exercises: [{ name: 'Goblet Squat', sets: 3, reps: 10, weight: 30 }] }] };
    const mk = (f) => { const c = GymLog.createCore({ storage: GymLog.createMemoryStorage(), assistant: adapter(f) }); c.setApiKey('sk-ant-fake-key-1234'); return c; };
    const good = await mk(fakeFetch(ok([textBlock(JSON.stringify(plan))]))).proposePlan({});
    assertEqual(good.status, 'ok');
    const refused = await mk(fakeFetch(ok([], { stop_reason: 'refusal' }))).proposePlan({});
    assertEqual([refused.status, refused.kind], ['error', 'refused']);
  });
})();
