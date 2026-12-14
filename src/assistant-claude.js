/* Production assistant adapter: asks Claude (Anthropic Messages API) for a plan. Interface (see core-assistant.js):
     complete({ apiKey, model, system, user, schema }) -> Promise<string>   (the reply text, JSON matching `schema`)
   Failures reject with an Error whose `kind` the core turns into a plain explanation.

   Why raw fetch and not the Anthropic SDK: this app is plain browser JS with no build step and no Node, so the SDK
   cannot be installed or bundled. Calling the Messages API directly from the browser is the one justified case for raw
   HTTP. Browser calls need the `anthropic-dangerous-direct-browser-access` header; the person's own API key is sent as
   `x-api-key` straight to api.anthropic.com and goes nowhere else (see docs/adr/0001).

   Request shape follows the current rules for the 5.5 models: no temperature/top_p/top_k, no thinking budget, no forced
   tool_choice; structured output through output_config.format; effort set explicitly; stop_reason checked before reading
   the content (refusal, max_tokens). Sonnet and Opus also opt into the server-side refusal `fallbacks` ("default");
   Haiku 5.5 has no server-side fallback, so none is sent for it. */
window.GymLog = window.GymLog || {};
GymLog.createClaudeAssistant = function (opts) {
  const doFetch = (opts && opts.fetch) || ((url, init) => window.fetch(url, init));
  const ENDPOINT = 'https://api.anthropic.com/v1/messages';
  const API_VERSION = '2026-10-21';
  const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
  const TIMEOUT_MS = 180000;
  // Settings choice -> API model id, and whether the server-side fallbacks parameter applies.
  const MODELS = {
    'sonnet-5.5': { api: 'claude-sonnet-5-5', fallbacks: true },
    'haiku-5.5': { api: 'claude-haiku-5-5', fallbacks: false },
    'opus-5.5': { api: 'claude-opus-5-5', fallbacks: true },
  };
  const MAX_TOKENS = 16000; // thinking counts toward this as well as the plan JSON

  const problem = (kind, message) => Object.assign(new Error(message), { kind });
  const statusKind = (s) => (s === 401 || s === 402 || s === 403 ? 'auth' : s === 429 ? 'rate-limit' : s >= 500 ? 'server' : 'bad-response');

  return {
    async complete(req) {
      const model = MODELS[req.model];
      if (!model) throw problem('bad-response', 'Unknown model setting');
      const headers = {
        'content-type': 'application/json',
        'x-api-key': req.apiKey,
        'anthropic-version': API_VERSION,
        'anthropic-dangerous-direct-browser-access': 'true',
      };
      const body = {
        model: model.api, max_tokens: MAX_TOKENS, system: req.system,
        messages: [{ role: 'user', content: req.user }],
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: req.schema } },
      };
      if (model.fallbacks) { body.fallbacks = 'default'; headers['anthropic-beta'] = FALLBACK_BETA; }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      let res, text;
      try {
        res = await doFetch(ENDPOINT, { method: 'POST', headers, body: JSON.stringify(body), credentials: 'omit', signal: controller.signal });
        text = await res.text();
      } catch (e) {
        throw problem('network', 'Could not reach the Claude API');
      } finally { clearTimeout(timer); }

      // Never put the response body or the key in the message: the body could echo the key.
      if (!res.ok) throw problem(statusKind(res.status), 'Claude API returned HTTP ' + res.status);
      let msg;
      try { msg = JSON.parse(text); } catch (e) { throw problem('bad-response', 'Claude API reply was not JSON'); }
      if (!msg || typeof msg !== 'object') throw problem('bad-response', 'Claude API reply had no message');
      if (msg.stop_reason === 'refusal') throw problem('refused', 'Claude declined the request');
      if (msg.stop_reason === 'max_tokens') throw problem('cut-off', 'Claude ran out of room before finishing');
      if (msg.stop_reason !== 'end_turn' || !Array.isArray(msg.content)) throw problem('bad-response', 'Unexpected stop_reason ' + msg.stop_reason);
      const texts = msg.content.filter((b) => b && b.type === 'text' && typeof b.text === 'string');
      if (!texts.length) throw problem('bad-response', 'Claude reply had no text');
      return texts[texts.length - 1].text;
    },
  };
};
