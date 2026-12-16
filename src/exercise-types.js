/* Exercise types: the one small shared helper every core module, prompt and screen uses, so the rules live in one place.
   An Exercise is Weighted (weight x reps), Bodyweight (reps only) or Timed (seconds only). `type` is stored on plan
   Exercises, library entries and Session Exercise snapshots. A missing type means 'weighted' EVERYWHERE (old plans,
   Sessions, backups, Claude replies); Weighted is stored without a `type` field so old and new data look alike.
   Target shapes: Weighted { sets, reps, weight }, Bodyweight { sets, reps }, Timed { sets, seconds }.
   Logged Set shapes: Weighted { weight, reps }, Bodyweight { reps }, Timed { seconds }. Pure functions, no storage. */
window.GymLog = window.GymLog || {};
GymLog.exerciseTypes = (function () {
  const TYPES = ['weighted', 'bodyweight', 'timed'];
  const LABELS = { weighted: 'Weighted', bodyweight: 'Bodyweight', timed: 'Timed' };
  const SECONDS = { min: 1, max: 600, step: 5, default: 30 };

  const isType = (v) => TYPES.indexOf(v) >= 0;
  // Effective type of an Exercise, Target, library entry or Session Exercise: missing or unknown means Weighted.
  const typeOf = (x) => (x && isType(x.type) ? x.type : 'weighted');
  const secondsOk = (v) => Number.isInteger(v) && v >= SECONDS.min && v <= SECONDS.max;

  // Default type from the name, used only when an Exercise is first created BY HAND and no type was chosen.
  // Whole name or name ending with a listed movement; anything loaded or machine-based stays Weighted.
  const TIMED_NAMES = ['plank', 'side plank', 'wall sit', 'dead hang', 'hollow hold', 'hollow body hold', 'l sit', 'lsit', 'bridge hold', 'boat pose', 'handstand hold'];
  const BODYWEIGHT_NAMES = ['push up', 'pushup', 'pull up', 'pullup', 'chin up', 'chinup', 'sit up', 'situp', 'crunch', 'dip', 'burpee', 'air squat', 'bodyweight squat', 'mountain climber', 'jumping jack'];
  const LOADED_WORDS = ['weighted', 'cable', 'machine', 'barbell', 'dumbbell', 'db', 'band', 'assisted', 'smith', 'loaded'];
  const words = (name) => String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  function endsWith(ws, term) {
    const t = term.split(' ');
    for (const plural of [false, true]) {
      const w = ws.slice();
      if (plural) { const last = w[w.length - 1]; if (!last || last.length < 2 || last.slice(-1) !== 's') continue; w[w.length - 1] = last.slice(0, -1); }
      if (w.length >= t.length && t.every((x, i) => w[w.length - t.length + i] === x)) return true;
    }
    return false;
  }
  function defaultTypeForName(name) {
    const ws = words(name);
    if (!ws.length || ws.some((w) => LOADED_WORDS.indexOf(w) >= 0)) return 'weighted';
    if (TIMED_NAMES.some((t) => endsWith(ws, t))) return 'timed';
    if (BODYWEIGHT_NAMES.some((t) => endsWith(ws, t))) return 'bodyweight';
    return 'weighted';
  }

  // Fields an Exercise (Target) of a type may carry, besides id/name/type.
  const FIELDS = { weighted: ['sets', 'reps', 'weight'], bodyweight: ['sets', 'reps'], timed: ['sets', 'seconds'] };
  const DEFAULTS = { sets: 3, reps: 10, weight: 0, seconds: SECONDS.default };
  // Just the Target fields for a type (plus `type` when not Weighted), taking values from `src` and defaults for gaps.
  function targetOf(type, src) {
    const out = {};
    if (type !== 'weighted') out.type = type;
    FIELDS[type].forEach((f) => { out[f] = src && src[f] !== undefined ? src[f] : DEFAULTS[f]; });
    return out;
  }
  // A fresh Session Exercise snapshot from a plan Exercise ({ id, name, type?, sets, reps/weight/seconds }).
  function snapshotOf(x) {
    const type = typeOf(x);
    const target = targetOf(type, x);
    delete target.type;
    const out = { exerciseId: x.id, name: x.name };
    if (type !== 'weighted') out.type = type;
    out.target = target;
    out.sets = [];
    return out;
  }
  // Seconds stepper (Session screen and plan editor): +/- 5 staying on the 5-second grid; an off-grid typed value (7, 45) steps to the next
  // grid value in the direction pressed. direction > 0 is up, otherwise down. Never below 5 or above 600 through the stepper.
  function stepSeconds(current, direction) {
    const g = SECONDS.step;
    const next = direction > 0 ? (Math.floor(current / g) + 1) * g : (Math.ceil(current / g) - 1) * g;
    return Math.min(SECONDS.max, Math.max(g, next));
  }
  // True for a stored plan Exercise ({ id, name, type?, ...Target fields }) with exactly the fields of its type. Used by backup import
  // and by Undo of Make permanent, so one rule decides what a saved Workout Day may contain.
  const nonEmpty = (v) => typeof v === 'string' && v.length > 0;
  const isPlanExercise = (x) => !!x && typeof x === 'object' && nonEmpty(x.id) && nonEmpty(x.name) && (x.type === undefined || isType(x.type)) && shapeProblem(x) === null;
  const isPlanDay = (d) => !!d && typeof d === 'object' && !Array.isArray(d) && nonEmpty(d.id) && nonEmpty(d.name) && Array.isArray(d.exercises) && d.exercises.every(isPlanExercise);
  // A plain-language problem when `x` carries a field its type forbids, or lacks / mis-sizes one it needs; else null.
  // Used by backup import. (Plan editing and Claude replies check their own limits but call the same field lists.)
  function shapeProblem(x, opts) {
    if (!x || typeof x !== 'object') return 'not an Exercise';
    if (x.type !== undefined && !isType(x.type)) return 'unknown type';
    const type = typeOf(x);
    if (!Number.isInteger(x.sets) || x.sets < 1) return 'bad sets';
    if (type !== 'timed' && (!Number.isInteger(x.reps) || x.reps < 1)) return 'bad reps';
    if (type === 'weighted' && !(typeof x.weight === 'number' && isFinite(x.weight) && x.weight >= 0)) return 'bad weight';
    if (type === 'timed' && !secondsOk(x.seconds)) return 'bad seconds';
    if (type !== 'weighted' && x.weight !== undefined) return 'weight not allowed';
    if (type !== 'timed' && x.seconds !== undefined) return 'seconds not allowed';
    if (type === 'timed' && x.reps !== undefined) return 'reps not allowed';
    return null;
  }
  // Same for one logged Set.
  function setProblem(type, s) {
    if (!s || typeof s !== 'object') return 'not a Set';
    if (type === 'weighted') return typeof s.weight === 'number' && isFinite(s.weight) && s.weight >= 0 && Number.isInteger(s.reps) && s.reps >= 1 && s.seconds === undefined ? null : 'bad Set';
    if (type === 'bodyweight') return Number.isInteger(s.reps) && s.reps >= 1 && s.weight === undefined && s.seconds === undefined ? null : 'bad Set';
    return secondsOk(s.seconds) && s.weight === undefined && s.reps === undefined ? null : 'bad Set';
  }

  // The one validator for an Exercise in a Claude reply (plan, Adjust, pasted plan). `x` has { name, sets, type?, reps?, weight?, seconds? }.
  // No type means Weighted. Returns { exercise } cleaned (type omitted for Weighted, only the type's fields) or { problem } as a phrase
  // that follows the Exercise's name ('needs ...'). A forbidden field must be absent or null; a weight of 0 on a non-Weighted Exercise is
  // ignored (Claude was told "0 for bodyweight" before types existed). limits = { sets, reps, weightLb }.
  function replyExercise(x, limits) {
    const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
    const none = (v) => v === undefined || v === null;
    if (x.type !== undefined && x.type !== null && !isType(x.type)) return { problem: 'has an unknown type; use weighted, bodyweight or timed.' };
    const type = typeOf(x);
    if (!whole(x.sets, limits.sets)) return { problem: 'needs a whole number of sets from 1 to ' + limits.sets + '.' };
    if (type === 'timed') {
      if (!whole(x.seconds, SECONDS.max)) return { problem: 'needs a whole number of seconds from ' + SECONDS.min + ' to ' + SECONDS.max + ' (it is a timed Exercise).' };
      if (!none(x.reps) || !none(x.weight) && x.weight !== 0) return { problem: 'is timed, so it has seconds and no reps or weight.' };
    } else {
      if (!whole(x.reps, limits.reps)) return { problem: 'needs a whole number of reps from 1 to ' + limits.reps + '.' };
      if (!none(x.seconds)) return { problem: 'has seconds, but only a timed Exercise does.' };
      if (type === 'bodyweight' && !none(x.weight) && x.weight !== 0) return { problem: 'is bodyweight, so it has reps and no weight.' };
      if (type === 'weighted' && (typeof x.weight !== 'number' || !isFinite(x.weight) || x.weight < 0 || x.weight > limits.weightLb)) {
        return { problem: 'needs a weight in pounds, as a number from 0 to ' + limits.weightLb + ' (0 for bodyweight).' };
      }
    }
    return { exercise: targetOf(type, x) };
  }
  // The type's Target as one line for Claude's prompts: '3x8 @ 135 lb', '3x12 (bodyweight)', '3x45 sec (timed)'.
  function promptTarget(x) {
    const type = typeOf(x);
    if (type === 'timed') return x.sets + 'x' + x.seconds + ' sec (timed)';
    if (type === 'bodyweight') return x.sets + 'x' + x.reps + ' (bodyweight)';
    return x.sets + 'x' + x.reps + ' @ ' + x.weight + ' lb';
  }
  // The Set fields of a Best Set in the shape of its type.
  const setShape = (type, t) => (type === 'timed' ? { seconds: t.seconds } : type === 'bodyweight' ? { reps: t.reps } : { weight: t.weight, reps: t.reps });
  // One Exercise's Best Set for Claude's recent results: { name, type?, weight?, reps?, seconds? }, or null with no Sets.
  function recentOf(e) {
    if (!e.sets.length) return null;
    const type = typeOf(e);
    return Object.assign({ name: e.name }, type === 'weighted' ? {} : { type }, setShape(type, bestSetOf(type, e.sets)));
  }
  // That, as text after the name: 'best 135 lb x 8', 'best 20 reps', 'best 45 sec'; the name gets '(timed)' / '(bodyweight)'.
  function recentText(r) {
    const type = typeOf(r);
    if (type === 'timed') return r.name + ' (timed): best ' + r.seconds + ' sec';
    if (type === 'bodyweight') return r.name + ' (bodyweight): best ' + r.reps + ' reps';
    return r.name + ': best ' + r.weight + ' lb x ' + r.reps;
  }

  // One shared formatter for how a Target reads everywhere: '3 x 8 at 135 lb', '3 x 15', '3 x 30 sec'.
  function formatTarget(x) {
    const type = typeOf(x);
    if (type === 'timed') return x.sets + ' x ' + x.seconds + ' sec';
    if (type === 'bodyweight') return x.sets + ' x ' + x.reps;
    return x.sets + ' x ' + x.reps + (x.weight ? ' at ' + x.weight + ' lb' : ' bodyweight');
  }
  // A logged Set (or Best Set): '135 x 8', '15 reps', '30 sec'.
  function formatSet(type, s) {
    if (type === 'timed') return s.seconds + ' sec';
    if (type === 'bodyweight') return s.reps + (s.reps === 1 ? ' rep' : ' reps');
    return s.weight + ' x ' + s.reps;
  }
  // The better of two Sets of the same type: Weighted heaviest weight (more reps breaks a tie), Bodyweight most reps, Timed longest.
  function betterSet(type, a, b) {
    if (!a) return b;
    if (!b) return a;
    if (type === 'timed') return b.seconds > a.seconds ? b : a;
    if (type === 'bodyweight') return b.reps > a.reps ? b : a;
    return b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a;
  }
  const bestSetOf = (type, sets) => sets.reduce((b, s) => betterSet(type, b, s), null);

  return { TYPES, LABELS, SECONDS, stepSeconds, isPlanExercise, isPlanDay, isType, typeOf, secondsOk, defaultTypeForName, targetOf, snapshotOf, shapeProblem, setProblem, replyExercise, promptTarget, setShape, recentOf, recentText, formatTarget, formatSet, betterSet, bestSetOf };
})();
