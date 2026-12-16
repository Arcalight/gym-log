/* Core module: feedback notes the owner jots down in the app. Stored on the phone only under 'feedbackNotes'
   (oldest first): [{ id, createdAt (ms), text, context }]. Nothing here is sent anywhere; the person copies the
   Markdown list out themselves. A note is at most 2000 characters; the list holds at most 200. */
(function () {
  const KEY = 'feedbackNotes', MAX_TEXT = 2000, MAX_NOTES = 200;
  const pad = (n) => (n < 10 ? '0' : '') + n;
  const day = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

  GymLog.registerCoreModule('feedback', (ctx) => {
    const load = () => ctx.storage.read(KEY) || [];
    const newestFirst = () => load().reverse();
    return {
      listFeedbackNotes: () => newestFirst(),
      // { text, context (screen name), now? } -> the saved note. Throws a plain-language message when refused.
      addFeedbackNote({ text, context, now } = {}) {
        const clean = String(text || '').trim();
        if (!clean) throw new Error('Write something first.');
        if (clean.length > MAX_TEXT) throw new Error('That note is ' + clean.length + ' characters; one note can be at most ' + MAX_TEXT + '. Please shorten it.');
        const list = load();
        if (list.length >= MAX_NOTES) throw new Error('You have ' + MAX_NOTES + ' notes, the most this app keeps. Copy them, then delete some to add more.');
        const note = { id: ctx.newId('note'), createdAt: now === undefined ? Date.now() : now, text: clean, context: String(context || '').trim().slice(0, 40) || 'App' };
        list.push(note);
        ctx.storage.write(KEY, list);
        return ctx.copy(note);
      },
      deleteFeedbackNote(id) { ctx.storage.write(KEY, load().filter((n) => n.id !== id)); },
      // "- [ ] text (date, screen)", newest first; extra lines of a note are indented so the bullet stays one item.
      feedbackNotesMarkdown: () => newestFirst().map((n) => '- [ ] ' + n.text.replace(/\r?\n/g, '\n  ') + ' (' + day(n.createdAt) + ', ' + n.context + ')').join('\n'),
    };
  });
})();
