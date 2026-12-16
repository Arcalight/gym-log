/* Wires production adapters into the core, starts the shell, registers the service worker. */
(function () {
  const storage = GymLog.createLocalStorage();
  storage.requestPersistence();
  const core = GymLog.createCore({ storage, assistant: GymLog.createClaudeAssistant() });
  GymLog.ui.holdTimer.setBeepsProvider(() => core.getCountdownBeeps());
  document.getElementById('me').addEventListener('click', () => GymLog.ui.openProfile());
  GymLog.ui.start({ core });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
