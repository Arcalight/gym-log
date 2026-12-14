# Gym Log design system

Direction: prototype A's light iOS look, tuned for a gym (one hand, arm's length, sweaty thumbs). One accent (blue), green only for "log / done", gold only for Personal Records, red only for danger. All styles live in `styles/app.css`; screens use shared classes and no inline styles. Dark mode follows `prefers-color-scheme`; motion honours `prefers-reduced-motion`.

## Tokens (CSS variables on `:root`)
- Palette: `--bg` #f2f2f7, `--surface` #fff, `--fill` #eeeef3, `--line` #d9d9df, `--ink` #1c1c1e, `--muted` #66666d, `--accent` #0a66d6 (+ `--accent-soft`, `--accent-ink`), `--good` #1f7a3a (+ `--good-soft`), `--gold` #7a5700 (+ `--gold-soft`), `--danger` #c4261d (+ `--danger-soft`). Text and button colours meet 4.5:1.
- Spacing: `--s1..--s6` = 4, 8, 12, 16, 24, 32 px. Radii: card 16, button 12, field 10, chip pill. Minimum tap target: `--tap` 44px (Session steppers 56px, Log Set 60px).
- Type (system font, SF on iPhone, tabular numbers): title 32/700, heading 22/700, exercise 19/650, body 17/400, label 15/600, caption 14 muted, tab label 12/600, Session value 40/700, stat 28/700. Inputs are 16px so iOS does not zoom on focus.
- Safe areas: `#app` pads top/left/right with `env(safe-area-inset-*)`; the tab bar pads the bottom; full-screen and bottom sheets do the same.

## Components
- Buttons `.btn` plus one of `.btn-primary`, `.btn-secondary`, `.btn-danger` (`.solid` for emphasis), `.btn-ghost`; `.btn-log` (green, Log Set); size `.btn-lg`, `.btn-sm`; `.btn-block` full width; `.btn-icon` 44px square; `.actions` side-by-side row.
- Card `.card` (`.card.tap` when the whole card is a button), `.card-title`, `.section-label`; stat tiles `.stat-grid > .stat`.
- List rows `.list > .list-row` with `.val` for the right-hand value (`.list-row.tap` for tappable rows).
- Chips `.chip` (`.pr`, `.good`, `.muted`); `.badge`.
- Steppers `.stepper-row > .label + .stepper > button, output` (big, Session) and `.stepper.compact` (Plan editor).
- Form fields `.field` wrapping a label and input/select/textarea, or `.input` on a bare control (`.input.num` for short numbers); `.check` checkbox row; `.seg` segmented control.
- Bottom sheet: `.sheet-backdrop > .sheet > .sheet-head + .sheet-body`; add `.sheet-full` (without the backdrop) for a full-screen sheet such as Profile and Settings.
- Banner `#banner.banner` above the tab bar (`.dot`, `.banner-main`, `.banner-go`).
- Empty state `.empty` (h2 plus p, optional `.btn`); inline error `.inline-error` (role="alert"); spinner `.spinner-block > .spinner` plus a text line, for "Claude is working".
- Icons: `GymLog.ui.icons` (line icons, `currentColor`); tabs pass one as `icon`.
- Utilities: `.grow`, `.ml-auto`, `.mt-1..4`, `.sub`, `.t-heading`, `.t-exercise`, `.t-label`, `.t-num-lg`.
