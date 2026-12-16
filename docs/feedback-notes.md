# Gym Log App: Feedback & Improvement Notes

## About this file

These are my personal notes, taken while using the gym log app at the gym. I use them to decide what to improve in future versions. Entries are rough and written in the moment, so treat each one as a request or observation, not a finished spec.

## Instructions for Claude Code

- Read this file before planning or starting any new work on the app.
- Treat the items below as the backlog of improvements. The order of items and sections does NOT indicate priority; a later idea may be more valuable than an earlier one. When I ask what to work on next, suggest an order based on value to me and effort required, and let me confirm before starting. If I mark an item with a priority (for example `[high]`), that overrides your suggestion.
- Before implementing an item, ask clarifying questions if the intent is ambiguous. Propose a short plan first for anything that changes data models or navigation.
- Check off an item (`[x]`) once it is implemented and I have confirmed it. Do not delete items; move finished ones to the "Done" section.
- Add new notes to "Inbox" at the bottom. I will paste them in as I go. Sort them into the right section when I ask.
- Keep changes small and focused, one item at a time, unless I ask for a batch.

## Improvement Backlog

### Workout Session UX


### Today Screen


### Workout Locations & Equipment

- [ ] **Select workout location.** Different locations have different equipment available. The app should remember what equipment is available at each location so I don't have to make manual changes every time I switch gyms.

### Workout Plans

- [ ] **Multiple workout plans, plus import and export.** Support having more than one workout plan, and switching between them. Add an export option and an import option so plans can be shared between different app users. Example: I might want to try a yoga plan for a while without losing the plan I'm currently using.

### Personalization


### Feedback

- [ ] **Share button for feedback notes.** Add a one-tap Share button next to Copy all in the Feedback sheet that opens the iPhone share sheet (Notes, Messages, Mail, etc.), so notes can leave the phone without copy and paste. Fall back to Copy all where sharing isn't available. Notes still never leave the phone unless I tap it.


## Inbox (new notes, not yet sorted)

- [ ] **Nutrition tracking (large; not for now).** Build nutrition tracking into the app so calories eaten can be compared side by side with calories burned through exercise. _(2026-12-15. Owner expects this to be a pretty large feature update. Questions for when it is picked up, not decisions: where food data comes from and whether it must work offline; how "calories burned" would be estimated, since the app only logs weights, reps and seconds today; whether this stays within the no-server, data-on-the-phone design in ADR 0001; and what "side by side" should show. Needs the full process in `docs/feature-workflow.md`, probably starting with `/grill-with-docs` and possibly `/wayfinder` given its size.)_
- [ ] **Apple Watch support (may need a native app).** Support the Apple Watch, for example for tracking and Apple Health information. _(2026-12-15. Owner is unsure whether this is possible as a web app. An earlier note in README.md ("Later") says HealthKit and watch apps are believed to need a native iOS app, which is unverified; see ADR 0001, which rejected a native app because it needs a Mac and a paid developer account. Next step when picked up: `/research` on what a web app can and cannot do with Apple Watch and Health, before any design.)_

## Done

- [x] **Timer beeps.** Last 5 seconds of a countdown beep once each second, with a slightly longer beep when it ends (ticket #21). _(implemented and live; confirmed on the owner's phone 2026-12-15: sound and length are good. Observed: with the app open it beeps whether the phone is on silent or the ringer is on; when the side button locks the phone there is no sound, only the finish beep and green screen after unlocking. That is expected (ADR 0002); the owner chose not to pursue sound while locked for now and may come back to it.)_

- [x] I don’t know that the total volume of weight is a valuable measurement to track. Let’s see if there’s something else that can be tracked in its place that would make sense. Also, certain exercises like planks require you to hold for a certain amount of time rather than do reps with a certain amount of weight. Currently the planks just say 0 pounds and it doesn’t make it clear exactly what metric is using? as in 30 seconds. Let’s update that for for exercises, it makes sense and if possible add a timer that you can start for each repetition, for example, if you have three sets of 30 seconds of holding the plank position, then it says that and you can press a button to start a timer for 30 seconds. The time for that timer should be adjustable if you need to do more or less for exercise (2026-12-15, Today) **→ spec: issue #16 (Exercise types, Best Set summary, and timers)** _(implemented as #17-#20, live; confirmed working on the owner's phone 2026-12-15: Best Set summary, Exercise types, Hold timer (flash and beep seen), Rest timer)_

- [x] **In-app feedback option.** Let me submit suggestions for improvements from inside the app while I'm at the gym. Goal: faster, more relevant feedback captured in the moment. _(implemented, awaiting owner confirmation)_

- [x] **Profile name and welcome message.** Add a name to the profile and possibly a welcome message to make the app feel more personal. _(implemented, awaiting owner confirmation)_

- [x] **Collapsible exercises during a session.** Exercises in a workout should be collapsible while I'm mid-session. Goal: make it clear at a glance which exercise I'm currently on and reduce clutter. _(implemented, awaiting owner confirmation)_

- [x] **Today screen is misleading after finishing a workout.** After I complete a workout, the screen shows the next workout in a big card, but that isn't relevant today. Rethink what the Today screen shows once the day's workout is done (for example, a completed/summary state instead of promoting the next workout). _(implemented, awaiting owner confirmation)_

