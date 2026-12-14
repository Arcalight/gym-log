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

  GymLog.registerCoreModule('assistant-paste', (ctx) => ({
    pastePlan(text) {
      const objects = jsonObjects(String(text));
      const raw = objects.find((o) => o && Array.isArray(o.days)) || objects[0];
      return { status: 'ok', proposal: ctx.proposeFromObject(raw) };
    },
  }));
})();
