# Gym Log

Offline-first iPhone Home Screen app (PWA) for building a workout plan, following it at the gym, and logging each Set live. Terms: see [GLOSSARY.md](GLOSSARY.md). Key decision: [ADR 0001](docs/adr/0001-offline-pwa-with-own-api-key-ai.md).

## v1 scope
- Per-person Profile (age, weight, goals, frequency incl. every other day, injuries, equipment, history), all optional
- AI plan building and Workout Day adjustments (Claude, user's own API key, default Sonnet 5.5, switchable) with preview, confirm, undo; no open-ended chat
- Workout Day editing; Schedule calendar with an "up next" suggestion
- Live Session logging (weight in lb x reps), resumes after interruption, Session Summary with Personal Records
- Exercise Guide: tap any Exercise name for a Claude-written description (arrives with the plan, cached offline) plus buttons that open a video search and an image search. Bundled photo library is a possible v2 (see research)
- Per-Exercise history with chart; manual JSON export/import (no nudges)
- Optional Rest timer (off by default, in Settings): a countdown after each logged Set, alerting only while the app is open (ADR 0002)
- Out of v1: per-Set notes, kg display, backup nudges, trainer chat, key proxy

## Later (v2/v3 ideas)
- Apple Watch / Apple Health tracking. Open question: HealthKit is, as far as I know, reachable only from a native iOS app, not from a Safari PWA, so this may mean a native app (Mac, Xcode, paid developer account) or a workaround such as Shortcuts. Needs research before committing.
- Bundled exercise photos (see `docs/research/exercise-images.md`)
- Per-Set notes, trainer-style chat, key proxy

## Constraints
- Each person's data stays on their phone; no personal data or keys in this repo
- No build step (`node` is not installed on the dev machine): plain HTML/JS/CSS, hosted on GitHub Pages
- Pushing is the owner's call

## Prototype
`prototype/ui-prototype.html` is a throwaway UI comparison (variants A/B/C). Open it in a browser; delete or move to a throwaway branch once a look is chosen.
