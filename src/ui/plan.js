/* Plan tab: list of Workout Days; tap one to edit its Exercises. All rules live in the core. */
GymLog.ui.registerTab({
  id: 'plan', label: 'Plan', icon: '&#128203;', title: 'Plan',
  render(el, { core }) {
    const e = GymLog.ui.esc;
    let openDayId = null, swapping = null, message = '';

    const attempt = (fn) => { try { fn(); message = ''; } catch (err) { message = err.message; } draw(); };
    const onAll = (sel, ev, fn) => el.querySelectorAll(sel).forEach((n) => n.addEventListener(ev, () => fn(n)));
    const libraryList = () => '<datalist id="exlib">' + core.getExerciseLibrary().map((x) => '<option value="' + e(x.name) + '">').join('') + '</datalist>';
    const msg = () => message ? '<div class="card sub plan-msg" style="color:#c00">' + e(message) + '</div>' : '';

    function drawList(plan) {
      el.innerHTML = msg() + plan.days.map((d, i) =>
        '<div class="card plan-day" data-day="' + e(d.id) + '">' +
        '<div class="row"><b class="open" style="flex:1;cursor:pointer">' + e(d.name) + '</b>' +
        '<button class="up" ' + (i === 0 ? 'disabled' : '') + ' aria-label="Move up">&#9650;</button>' +
        '<button class="down" ' + (i === plan.days.length - 1 ? 'disabled' : '') + ' aria-label="Move down">&#9660;</button></div>' +
        '<div class="sub open" style="cursor:pointer">' + d.exercises.length + ' exercises: ' + e(d.exercises.map((x) => x.name).join(', ') || 'none yet') + '</div></div>').join('') +
        '<div class="card"><div class="row"><input id="newday" placeholder="New Workout Day name" style="flex:1"><button id="addday">Add</button></div></div>';
      onAll('.plan-day .open', 'click', (n) => { openDayId = n.closest('.plan-day').dataset.day; draw(); });
      onAll('.plan-day .up', 'click', (n) => { const i = plan.days.findIndex((d) => d.id === n.closest('.plan-day').dataset.day); attempt(() => core.moveWorkoutDay(plan.days[i].id, i - 1)); });
      onAll('.plan-day .down', 'click', (n) => { const i = plan.days.findIndex((d) => d.id === n.closest('.plan-day').dataset.day); attempt(() => core.moveWorkoutDay(plan.days[i].id, i + 1)); });
      el.querySelector('#addday').addEventListener('click', () => attempt(() => core.addWorkoutDay(el.querySelector('#newday').value)));
    }

    function drawDay(plan, d) {
      const nums = (x, k) => '<button class="step" data-ex="' + e(x.id) + '" data-k="' + k + '" data-by="-1">-</button><span>' + x[k] + '</span><button class="step" data-ex="' + e(x.id) + '" data-k="' + k + '" data-by="1">+</button>';
      el.innerHTML = msg() + libraryList() +
        '<div class="card"><div class="row"><button id="back">&#8249; Plan</button><input id="dayname" value="' + e(d.name) + '" style="flex:1" aria-label="Workout Day name"></div></div>' +
        d.exercises.map((x, i) =>
          '<div class="card plan-ex" data-ex="' + e(x.id) + '">' +
          '<div class="row"><input class="exname" value="' + e(x.name) + '" style="flex:1" aria-label="Exercise name">' +
          '<button class="up" ' + (i === 0 ? 'disabled' : '') + '>&#9650;</button><button class="down" ' + (i === d.exercises.length - 1 ? 'disabled' : '') + '>&#9660;</button></div>' +
          '<div class="row"><span class="sub">Sets</span>' + nums(x, 'sets') + '<span class="sub">Reps</span>' + nums(x, 'reps') +
          '<span class="sub">lb</span><input class="wt" type="number" min="0" step="5" value="' + x.weight + '" style="width:64px"></div>' +
          '<div class="row">' + (swapping === x.id
            ? '<input class="swapname" list="exlib" placeholder="Replace with..." style="flex:1"><button class="doswap">Swap</button>'
            : '<button class="swap">Swap</button><button class="remove">Remove</button>') + '</div></div>').join('') +
        '<div class="card"><div class="row"><input id="newex" list="exlib" placeholder="Add Exercise" style="flex:1"><button id="addex">Add</button></div></div>' +
        '<div class="card"><button id="delday">Delete this Workout Day</button></div>';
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
      onAll('.step', 'click', (n) => {
        const x = d.exercises.find((y) => y.id === n.dataset.ex);
        attempt(() => core.updateTarget(d.id, x.id, { [n.dataset.k]: Math.max(1, x[n.dataset.k] + Number(n.dataset.by)) }));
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
