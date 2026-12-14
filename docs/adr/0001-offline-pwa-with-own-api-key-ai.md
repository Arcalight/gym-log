# Offline-first PWA with in-app Claude via the user's own API key

Gym Log is a Home Screen PWA hosted on GitHub Pages. All data stays on each phone (local storage, JSON export/import for backup); logging and viewing never need a network. Plan building and injury adjustments call the Claude API directly from the app, using an API key the user pastes into Settings (default model Sonnet 5.5, switchable). A "Copy my context" export remains as a fallback that works with any AI.

Rejected: a Claude artifact (uses a subscription, but unverified offline and unusable by a spouse without Claude); a native iOS app (needs a Mac and a paid developer account); a key-holding proxy server (more to run; may be added later if a key on the phone becomes a concern).

Consequences: the key lives only on the device, so use a dedicated key with a monthly spend limit. Each user has separate data and no accounts; a second user may use the owner's key.
