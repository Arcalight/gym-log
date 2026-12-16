# Gym Log

A personal workout app for use at the gym: build a plan, follow it, and log what was lifted as it happens. Each person has their own data.

## Language

**Exercise**:
A named movement, such as Bench Press, that can be planned and logged. Created the first time it is used; renaming keeps its history.
_Avoid_: Lift, movement, move

**Workout Plan**:
A person's overall program, made of named Workout Days.
_Avoid_: Program, routine, split

**Workout Day**:
One named template within a Workout Plan, such as "Push", holding an ordered list of Exercises with target sets and reps. Picked by hand at the gym; the Schedule only suggests which one is next.
_Avoid_: Routine, template, day

**Session**:
One real gym visit in which a Workout Day is performed. Begins with Start and ends with Finish; changes made during a Session apply to that Session only.
_Avoid_: Workout, visit, log

**Schedule**:
The projected calendar of upcoming Workout Days, derived from the Workout Plan's order, the Profile's training frequency, and the last finished Session. It is a forecast, not a commitment: a missed day shifts later days forward.
_Avoid_: Calendar (for the data), rotation, program

**Set**:
One logged effort within a Session: a weight in pounds and a number of reps.
_Avoid_: Round, entry

**Exercise Guide**:
A short written explanation of an Exercise: what the equipment looks like, how to set up, the steps, and common mistakes. Written by Claude, kept on the phone once received, and opened by tapping the Exercise name.
_Avoid_: Tutorial, instructions, how-to

**Target**:
The planned sets and reps for an Exercise in a Workout Day. A guide only; a person may log more or fewer Sets.
_Avoid_: Goal, prescription

**Session Summary**:
The result shown when a Session is finished: duration, Exercises done, total Sets, total volume, personal records, and comparison with the previous Session of the same Workout Day.
_Avoid_: Report, recap

**Volume**:
Weight multiplied by reps, summed over Sets.
_Avoid_: Tonnage, load

**Personal Record**:
The heaviest weight lifted for an Exercise at one or more reps. A best single-Set Volume is noted separately.
_Avoid_: PR (in prose), max, 1RM

**Profile**:
A person's own details used to tailor a Workout Plan: age, weight, goals, training frequency (a number of days per week, or every other day), injuries, equipment, and training history, plus an optional first name used only for the Today greeting (never sent to Claude). All optional. Every person who uses the app has their own.
_Avoid_: Account, settings
