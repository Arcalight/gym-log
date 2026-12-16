# Gym Log

A personal workout app for use at the gym: build a plan, follow it, and log what was lifted as it happens. Each person has their own data.

## Language

**Exercise**:
A named movement, such as Bench Press, that can be planned and logged. Has an Exercise type. Created the first time it is used; renaming keeps its history.
_Avoid_: Lift, movement, move

**Workout Plan**:
A person's overall program, made of named Workout Days.
_Avoid_: Program, routine, split

**Workout Day**:
One named template within a Workout Plan, such as "Push", holding an ordered list of Exercises with target sets and reps. Picked by hand at the gym; the Schedule only suggests which one is next.
_Avoid_: Routine, template, day

**Session**:
One real gym visit in which a Workout Day is performed. Begins with Start and ends with Finish; changes made during a Session apply to that Session only. Text shown to the person may say "workout" for a Session; code, docs and this glossary say Session.
_Avoid_: Visit, log

**Schedule**:
The projected calendar of upcoming Workout Days, derived from the Workout Plan's order, the Profile's training frequency, and the last finished Session. It is a forecast, not a commitment: a missed day shifts later days forward.
_Avoid_: Calendar (for the data), rotation, program

**Exercise type**:
How an Exercise is measured. **Weighted**: weight in pounds and reps. **Bodyweight**: reps only. **Timed**: seconds held. Set on the Exercise; Exercises saved before types existed are Weighted.
_Avoid_: Kind, mode

**Set**:
One logged effort within a Session, shaped by its Exercise's type: a weight in pounds and reps (Weighted), reps (Bodyweight), or seconds (Timed).
_Avoid_: Round, entry

**Exercise Guide**:
A short written explanation of an Exercise: what the equipment looks like, how to set up, the steps, and common mistakes. Written by Claude, kept on the phone once received, and opened by tapping the Exercise name.
_Avoid_: Tutorial, instructions, how-to

**Target**:
The plan for an Exercise in a Workout Day: a number of Sets, each with reps and weight (Weighted), reps (Bodyweight), or seconds (Timed). A guide only; a person may log more or fewer Sets.
_Avoid_: Goal, prescription

**Session Summary**:
The result shown when a Session is finished: duration, total Sets, each Exercise's Best Set with its change since last time, and Personal Records.
_Avoid_: Report, recap

**Best Set**:
An Exercise's top Set in a Session: the heaviest weight (more reps breaks a tie) for Weighted, the most reps for Bodyweight, the longest hold for Timed.
_Avoid_: Top set, max

**Last time**:
The most recent earlier finished Session that included an Exercise, whichever Workout Day it was done under. The Best Set is compared against it.
_Avoid_: Previous Session (that would mean the same Workout Day)

**Personal Record**:
A Best Set that beats every earlier one for that Exercise: the heaviest weight at one or more reps (Weighted), the most reps in one Set (Bodyweight), or the longest hold (Timed). The first time an Exercise is ever done is not a record.
_Avoid_: PR (in prose), max, 1RM, Volume

**Hold timer**:
A countdown a person starts for a Set of a Timed Exercise, showing the remaining seconds. Never logs a Set by itself. Alerts (sound, screen flash, vibration where the phone allows) only while the app is open.
_Avoid_: Stopwatch

**Rest timer**:
An optional countdown that starts after a Set is logged (of any type). Off by default; a setting turns it on. Never logs anything; Skip dismisses it. Alerts the same way as the Hold timer.
_Avoid_: Break timer

**Profile**:
A person's own details used to tailor a Workout Plan: age, weight, goals, training frequency (a number of days per week, or every other day), injuries, equipment, and training history, plus an optional first name used only for the Today greeting (never sent to Claude). All optional. Every person who uses the app has their own.
_Avoid_: Account, settings
