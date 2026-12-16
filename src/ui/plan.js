/* Plan tab: list of Workout Days; tap one to edit its Exercises. All rules live in the core. */
GymLog.ui.registerTab({
  id: 'plan', label: 'Plan', icon: GymLog.ui.icons.plan, title: 'Plan',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    let openDayId = null, swapping = null, message = '';

    const attempt = (fn) => { try { fn(); message = ''; } catch (err) { message = err.message; } draw(); };
    const onAll = (sel, ev, fn) => el.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, () => fn(n)));
    const libraryList = () => '<datalist id="exlib">' + core.getExerciseLibrary().map((x) => '<option value="' + e(x.name) + '">').join('') + '</datalist>';
    const msg = () => message ? GymLog.ui.errorBox(message, 'plan-msg') : '';
    const moveBtns = (first, last) => '<button class="btn btn-icon up" ' + (first ? 'disabled' : '') + ' aria-label="Move up">&#9650;</button>' +
      '<button class="btn btn-icon down" ' + (last ? 'disabled' : '') + ' aria-label="Move down">&#9660;</button>';

    function drawList(plan) {
      const undo = core.canUndoPlanReplacement() ? '<div class="card"><div class="card-title">Claude replaced your plan</div><p class="sub">Not what you wanted? Undo puts your previous plan back.</p><div class="actions"><button class="btn btn-secondary" id="undoplan">Undo</button></div></div>' : '';
      el.innerHTML = msg() + undo + GymLog.ui.adjustUndoCard(core) +
        '<div class="card"><div class="card-title">Build my plan with Claude</div><p class="sub">Claude uses your Profile to propose a plan. You review it before anything changes.</p><div class="actions"><button class="btn btn-primary" id="buildplan">Build my plan with Claude</button></div><div class="actions"><button class="btn btn-secondary" id="buildother">Use another AI (no key)</button></div></div>' +
        (plan.days.length ? '' : '<div class="empty"><h2>No Workout Days yet</h2><p>Name your first day below, then add Exercises to it.</p></div>') +
        plan.days.map((d, i) =>
        '<div class="card plan-day" data-day="' + e(d.id) + '">' +
        '<div class="ex-head"><button class="open plan-open grow"><span class="t-exercise">' + e(d.name) + '</span>' +
        '<span class="sub plan-sub">' + d.exercises.length + (d.exercises.length === 1 ? ' exercise: ' : ' exercises: ') + e(d.exercises.map((x) => x.name).join(', ') || 'none yet') + '</span></button>' +
        moveBtns(i === 0, i === plan.days.length - 1) + '</div></div>').join('') +
        '<div class="card"><div class="card-title">New Workout Day</div><div class="row"><input class="input" id="newday" placeholder="Name, e.g. Pull Day" aria-label="New Workout Day name"><button class="btn btn-primary" id="addday">Add</button></div></div>';
      onAll('.plan-day .open', 'click', (n) => { openDayId = n.closest('.plan-day').dataset.day; draw(); });
      onAll('.plan-day .up', 'click', (n) => { const i = plan.days.findIndex((d) => d.id === n.closest('.plan-day').dataset.day); attempt(() => core.moveWorkoutDay(plan.days[i].id, i - 1)); });
      onAll('.plan-day .down', 'click', (n) => { const i = plan.days.findIndex((d) => d.id === n.closest('.plan-day').dataset.day); attempt(() => core.moveWorkoutDay(plan.days[i].id, i + 1)); });
      el.querySelector('#buildplan').addEventListener('click', () => GymLog.ui.openPlanBuilder({ onDone: draw }));
      el.querySelector('#buildother').addEventListener('click', () => GymLog.ui.openPlanBuilder({ start: 'copy', onDone: draw }));
      const u = el.querySelector('#undoplan');
      GymLog.ui.bindAdjustUndo(el, core, (r) => attempt(() => { if (!r.ok) throw new Error(r.message); }));
      if (u) u.addEventListener('click', () => attempt(() => core.undoPlanReplacement()));
      el.querySelector('#addday').addEventListener('click', () => attempt(() => core.addWorkoutDay(el.querySelector('#newday').value)));
    }

    const TT = GymLog.exerciseTypes;
    // Three-way type selector (the shared .seg control; each button keeps the 44px tap target).
    const typeSeg = (x) => '<div class="seg type-seg" role="group" aria-label="Exercise type">' + TT.TYPES.map((t) =>
      '<button data-type="' + t + '" class="' + (TT.typeOf(x) === t ? 'on' : '') + '" aria-pressed="' + (TT.typeOf(x) === t) + '">' + TT.LABELS[t] + '</button>').join('') + '</div>';

    function drawDay(plan, d) {
      const nums = (x, k) => '<div class="stepper compact"><button class="step" data-ex="' + e(x.id) + '" data-k="' + k + '" data-by="-1" aria-label="Fewer ' + k + '">−</button><output>' + x[k] + '</output><button class="step" data-ex="' + e(x.id) + '" data-k="' + k + '" data-by="1" aria-label="More ' + k + '">+</button></div>';
      // Target inputs that fit the type: Sets always; Reps for Weighted and Bodyweight; Weight for Weighted; Seconds (5-second steps) for Timed.
      const secs = (x) => '<div class="stepper compact"><button class="step" data-ex="' + e(x.id) + '" data-k="seconds" data-by="-' + TT.SECONDS.step + '" aria-label="5 seconds less">−</button>' +
        '<input class="input num secs" type="number" inputmode="numeric" min="' + TT.SECONDS.min + '" max="' + TT.SECONDS.max + '" step="' + TT.SECONDS.step + '" value="' + x.seconds + '" aria-label="Seconds">' +
        '<button class="step" data-ex="' + e(x.id) + '" data-k="seconds" data-by="' + TT.SECONDS.step + '" aria-label="5 seconds more">+</button></div>';
      const params = (x) => {
        const type = TT.typeOf(x);
        return '<div class="param"><span class="sub">Sets</span>' + nums(x, 'sets') + '</div>' +
          (type === 'timed' ? '<div class="param"><span class="sub">Seconds</span>' + secs(x) + '</div>' : '<div class="param"><span class="sub">Reps</span>' + nums(x, 'reps') + '</div>') +
          (type === 'weighted' ? '<div class="param"><span class="sub">Weight (lb)</span><input class="input num wt" type="number" inputmode="decimal" min="0" step="5" value="' + x.weight + '" aria-label="Weight in lb"></div>' : '');
      };
      el.innerHTML = msg() + libraryList() +
        '<div class="card"><div class="row tight"><button class="btn btn-ghost" id="back">&#8249; Plan</button></div><label class="field mt-2">Workout Day name<input id="dayname" value="' + e(d.name) + '"></label></div>' +
        d.exercises.map((x, i) =>
          '<div class="card plan-ex" data-ex="' + e(x.id) + '">' +
          '<div class="row tight"><input class="input exname" value="' + e(x.name) + '" aria-label="Exercise name"><button class="btn btn-ghost btn-sm" data-guide="' + e(x.name) + '" aria-label="How to do ' + e(x.name) + '">Guide</button>' + moveBtns(i === 0, i === d.exercises.length - 1) + '</div>' +
          typeSeg(x) + '<div class="param-row">' + params(x) + '</div>' +
          '<div class="row">' + (swapping === x.id
            ? '<input class="input swapname" list="exlib" placeholder="Replace with..." aria-label="Replacement Exercise"><button class="btn btn-primary doswap">Swap</button>'
            : '<button class="btn btn-secondary swap">Swap</button><button class="btn btn-danger remove">Remove</button>') + '</div></div>').join('') +
        '<div class="card"><div class="card-title">Add Exercise</div><div class="row"><input class="input" id="newex" list="exlib" placeholder="Exercise name" aria-label="New Exercise name"><button class="btn btn-primary" id="addex">Add</button></div></div>' +
        '<button class="btn btn-danger btn-block" id="delday">Delete this Workout Day</button>';
      const exId = (n) => n.closest('.plan-ex').dataset.ex;
      el.querySelector('#back').addEventListener('click', () => { openDayId = null; swapping = null; draw(); });
      el.querySelector('#dayname').addEventListener('change', (ev) => attempt(() => core.renameWorkoutDay(d.id, ev.target.value)));
      el.querySelector('#addex').addEventListener('click', () => attempt(() => core.addExercise(d.id, el.querySelector('#newex').value)));
      el.querySelector('#delday').addEventListener('click', () => { if (confirm('Delete ' + d.name + '?')) attempt(() => { core.deleteWorkoutDay(d.id); openDayId = null; }); });
      onAll('.exname', 'change', (n) => attempt(() => core.renameExercise(exId(n), n.value)));
      onAll('.plan-ex .up', 'click', (n) => { const i = d.exercises.findIndex((x) => x.id === exId(n)); attempt(() => core.moveExercise(d.id, exId(n), i - 1)); });
      onAll('.plan-ex .down', 'click', (n) => { const i = d.exercises.findIndex((x) => x.id === exId(n)); attempt(() => core.moveExercise(d.id, exId(n), i + 1)); });
      onAll('.plan-ex .remove', 'click', (n) => attempt(() => core.removeExercise(d.id, exId(n))));
      onAll('.plan-ex .swap', 'click', (n) => { swapping = exId(n); draw(); });
      onAll('.plan-ex .doswap', 'click', (n) => attempt(() => { core.swapExercise(d.id, exId(n), n.parentNode.querySelector('.swapname').value); swapping = null; }));
      onAll('.plan-ex .wt', 'change', (n) => attempt(() => core.updateTarget(d.id, exId(n), { weight: Number(n.value) })));
      onAll('.plan-ex .secs', 'change', (n) => attempt(() => core.updateTarget(d.id, exId(n), { seconds: Number(n.value) })));
      onAll('.type-seg button', 'click', (n) => attempt(() => core.updateTarget(d.id, exId(n), { type: n.dataset.type })));
      onAll('.step', 'click', (n) => {
        const x = d.exercises.find((y) => y.id === n.dataset.ex);
        const max = n.dataset.k === 'seconds' ? TT.SECONDS.max : Infinity;
        attempt(() => core.updateTarget(d.id, x.id, { [n.dataset.k]: n.dataset.k === 'seconds' ? TT.stepSeconds(x.seconds, Number(n.dataset.by)) : Math.min(max, Math.max(1, x[n.dataset.k] + Number(n.dataset.by))) }));
      });
    }

    function draw() {
      const plan = core.getWorkoutPlan();
      const d = plan.days.find((x) => x.id === openDayId);
      if (d) drawDay(plan, d); else { openDayId = null; drawList(plan); }
    }
    draw();
  },
});
