/* Core module: Today greeting from the Profile's optional first name and the device clock (`now`, injectable).
   getGreeting({ now }) -> "Good morning, Sam" (before 12), "Good afternoon" (12 to 16), "Good evening" (17 on, and after midnight),
   or null when no name is set. The name stays on the phone: it is not part of anything sent to Claude. */
(function () {
  GymLog.registerCoreModule('greeting', (ctx) => ({
    getGreeting({ now } = {}) {
      const name = ((ctx.storage.read('profile') || {}).firstName || '').trim();
      if (!name) return null;
      const h = new Date(now === undefined ? Date.now() : now).getHours();
      return (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening') + ', ' + name;
    },
  }));
})();
