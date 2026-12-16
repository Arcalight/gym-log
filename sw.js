/* Service worker: caches the app shell so the app opens offline.
   Bump CACHE when shipping changes; add every new shell file to SHELL. */
const CACHE = 'gymlog-shell-v15';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'styles/app.css',
  'src/exercise-types.js', 'src/core.js', 'src/core-profile.js', 'src/core-timer-settings.js', 'src/core-plan.js', 'src/core-sessions.js', 'src/core-summary.js', 'src/core-backup.js', 'src/core-schedule.js', 'src/core-session-changes.js', 'src/core-assistant.js', 'src/core-assistant-paste.js', 'src/core-adjust.js', 'src/core-today.js', 'src/core-feedback.js', 'src/ui/feedback.js', 'src/core-greeting.js', 'src/core-session-focus.js', 'src/assistant-prompts-adjust.js', 'src/ui/adjust.js', 'src/assistant-prompts.js', 'src/assistant-claude.js', 'src/ui/plan-builder.js', 'src/guide-seeds.js', 'src/guide-prompts.js', 'src/core-guides.js', 'src/ui/exercise-guide.js', 'src/ui/summary.js', 'src/ui/session.js', 'src/countdown.js', 'src/ui/timer-alerts.js', 'src/ui/hold-timer.js', 'src/storage-local.js',
  'src/ui/shell.js', 'src/ui/today.js', 'src/ui/plan.js', 'src/ui/calendar.js', 'src/ui/history.js', 'src/ui/profile.js', 'src/ui/main.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Cache first, fall back to network. User data lives in localStorage, untouched by cache updates.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Never touch calls to other origins (api.anthropic.com): they are never cached or intercepted, and never see the app shell cache.
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
