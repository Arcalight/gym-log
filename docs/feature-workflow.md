# How features get added

The owner collects ideas in `docs/feedback-notes.md`. Each idea goes through the stages below. Skills live in the Home Repo (`.claude/skills/`); run the agent from there with this repo as the target. `/ask-matt` lists every skill and where it fits.

## The size gate

- **Small** (one screen, no stored-data change, no new glossary term): make it one GitHub issue and `/implement` it. Skip the interview and spec.
- **Anything else** (changes stored data, navigation, or the glossary): run the full path below.

## Stages

| Stage | What happens | Skill |
|---|---|---|
| 1. Inbox | Owner pastes notes into the file's Inbox (Copy all from the in-app Feedback sheet works). Agent sorts them when asked and suggests an order; the owner confirms. | none. (`/triage` is only for issues others filed.) |
| 2. Decide | Apply the size gate. Owner marks priorities with `[high]`. | none |
| 3. Design | Interview to settle behaviour and words. Updates `GLOSSARY.md`, and an ADR when a decision is hard to reverse, surprising and a real trade-off. | `/grill-with-docs` (uses `/grilling`, `/domain-modeling`) |
| 3a. | A question only a running thing can answer (what a screen looks like): throwaway prototype, kept on a `prototype/` branch. | `/prototype`, with `/handoff` in and out |
| 3b. | A fact to look up (platform limits, datasets): background agent writing a cited note under `docs/research/`. | `/research` |
| 3c. | An effort too big and foggy for one interview. | `/wayfinder` |
| 4. Spec | Turn the settled interview into a GitHub issue labelled `ready-for-agent`. Link it from the notes line. | `/to-spec` |
| 5. Tickets | Split the spec into tracer-bullet tickets with blocking edges. Owner approves the breakdown. | `/to-tickets` |
| 6. Build | Several tickets: one integration branch with implementers in parallel. One ticket: build it directly. Both drive tests first. UI work also uses the design plugin. | `/implement-spec` or `/implement`, with `/tdd` and `frontend-design` |
| 7. Review | Two-axis review (standards, spec) of the whole branch; fixes in one pass. | `/code-review` |
| 8. Release | Merge to `main`, bump `CACHE` in `sw.js`, push, check the live site. Each slice ships on its own, and never two data-model changes in one push. Pushing is the owner's call. The agent gives a short "Try it at the gym" checklist of what only a phone can verify. | none (`/wizard` for human-only steps like creating keys) |
| 9. Confirm | Owner tries it at the gym. Only then does the notes line move to **Done**. | none |
| 10. Look back | After a build that went sideways, or now and then: what in the environment should change (checks, standards, pointers). | `/retro` |

## Also

- Something broken: `/diagnosing-bugs`, then `/retro`.
- Now and then: `/improve-codebase-architecture`.
- Confusing wording from the agent: `/wait-what`.
- Long sessions: decide at phase boundaries whether to continue, `/clear`, `/handoff`, use a subagent, or `/compact` (see `/ask-matt`).

## Rules that carry over

- Notes line order is not priority; only `[high]` is.
- Never push, or make anything public, unasked.
- No personal data or API keys in the repo. Commits use the GitHub noreply address (set in this repo's git config).
- Old stored data and old backups must keep working after any data change.
