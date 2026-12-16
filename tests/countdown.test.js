/* Countdown timer logic through its public interface, with an injected clock. No DOM. */
(function () {
const mk = () => { const clock = { t: 1000000 }; return { clock, cd: GymLog.createCountdown({ now: () => clock.t }) }; };

test('countdown: remaining counts down from the started seconds using the clock', () => {
  const { clock, cd } = mk();
  assertEqual(cd.state(), 'idle');
  cd.start(30);
  assertEqual([cd.state(), cd.remaining()], ['running', 30]);
  clock.t += 12000;
  assertEqual(cd.remaining(), 18);
});

test('countdown: at the end time it is done, even if nobody looked in between (page was hidden)', () => {
  const { clock, cd } = mk();
  cd.start(30);
  clock.t += 29000;
  assertEqual([cd.state(), cd.isDone(), cd.remaining()], ['running', false, 1]);
  clock.t += 600000; // the page was hidden for ten minutes
  assertEqual([cd.state(), cd.isDone(), cd.remaining()], ['done', true, 0]);
});

test('countdown: done hooks fire once when tick() sees the end, with the full duration; never before', () => {
  const { clock, cd } = mk();
  const seen = [];
  cd.onDone((secs) => seen.push(secs));
  cd.start(30);
  clock.t += 10000; cd.tick();
  assertEqual(seen, [], 'not yet');
  clock.t += 20000; cd.tick(); cd.tick();
  assertEqual(seen, [30], 'once, with the duration');
  cd.start(5); clock.t += 5000; cd.tick();
  assertEqual(seen, [30, 5], 'a later countdown fires again');
});

test('countdown: stop returns the elapsed whole seconds (rounded) and goes idle; under 1 second is 0', () => {
  const { clock, cd } = mk();
  cd.start(30); clock.t += 17600;
  assertEqual(cd.stop(), 18);
  assertEqual([cd.state(), cd.remaining()], ['idle', 0]);
  cd.start(30); clock.t += 400;
  assertEqual(cd.stop(), 0, 'a tap and an instant stop');
  cd.start(30); clock.t += 99000; // finished long ago
  assertEqual(cd.stop(), 30, 'never more than the duration');
  assertEqual(cd.stop(), 0, 'nothing running');
});

test('countdown: starting while one is running is ignored, so there is no double start', () => {
  const { clock, cd } = mk();
  cd.start(30); clock.t += 10000;
  cd.start(60);
  assertEqual(cd.remaining(), 20, 'the first countdown carries on');
  assertEqual(cd.duration(), 30);
});
})();
