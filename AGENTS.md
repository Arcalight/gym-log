# Gym Log

Offline-first iPhone PWA for planning workouts, logging Sets live, and getting Claude's help. Read `README.md` (scope, constraints) and `GLOSSARY.md` (vocabulary) first. Key decisions: `docs/adr/` (0001 offline PWA with own API key; 0002 timers alert only while the app is open). New features follow `docs/feature-workflow.md`; the owner's backlog is `docs/feedback-notes.md`.

## Constraints
- Plain HTML/JS/CSS, no build step (`node` is not installed on the dev machine). Tests run in a browser; use headless Chrome at C:\Program Files\Google\Chrome\Application\chrome.exe (headless Edge returned empty output).
- `src/exercise-types.js` (`GymLog.exerciseTypes`) is the one deliberate shared helper used by every core module and the UI (the only exception to "core modules cannot call each other"); the per-type rules live there.
- `gh` is not on PATH; use "/c/Program Files/GitHub CLI/gh.exe".
- No personal data, profiles, or API keys in the repo. The repo is public and deployed from `main` via GitHub Pages (https://arcalight.github.io/gym-log/); never push unasked, and commits must use the GitHub noreply address.
- Skills live in the Home Repo (`C:\Users\Andrew Work\Documents\Claude\HomeRepo`); run the agent from there with this repo as the target.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for Arcalight/gym-log (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.
