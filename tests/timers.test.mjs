import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTimer, remaining, progress, pause, resume, addMinute, reconcile, sortTimers,
  nextToFinish, activeCount, formatClock, hmsToMs, dismiss, rename, ringAngles, STATUS, MINUTE, PRESETS,
} from '../src/js/lib/timers.js';

const T0 = 1_700_000_000_000;

test('countdown comes from the absolute end time', () => {
  const t = createTimer({ label: 'Pasta', durationMs: 10 * MINUTE }, T0);
  assert.equal(t.endAt, T0 + 10 * MINUTE);
  assert.equal(remaining(t, T0), 10 * MINUTE);
  assert.equal(remaining(t, T0 + 4 * MINUTE), 6 * MINUTE);
  assert.equal(remaining(t, T0 + 11 * MINUTE), 0);
  assert.equal(progress(t, T0 + 5 * MINUTE), 0.5);
  assert.equal(formatClock(remaining(t, T0 + 1500)), '09:59');
});

test('pause stores what is left; resume sets a new end time', () => {
  let t = createTimer({ label: 'Simmer', durationMs: 20 * MINUTE }, T0);
  t = pause(t, T0 + 5 * MINUTE);
  assert.equal(t.status, STATUS.PAUSED);
  assert.equal(remaining(t, T0 + 60 * MINUTE), 15 * MINUTE, 'paused timers do not count down');
  t = resume(t, T0 + 30 * MINUTE);
  assert.equal(t.endAt, T0 + 45 * MINUTE);
  assert.equal(remaining(t, T0 + 30 * MINUTE), 15 * MINUTE);
});

test('timers that finished while the app was closed are marked done on resume', () => {
  const a = createTimer({ label: 'Eggs', durationMs: 9 * MINUTE }, T0);
  const b = createTimer({ label: 'Dough', durationMs: 60 * MINUTE }, T0);
  const c = pause(createTimer({ label: 'Paused', durationMs: 1 * MINUTE }, T0), T0 + 1000);
  // App closed, reopened 30 minutes later.
  const r = reconcile([a, b, c], T0 + 30 * MINUTE);
  assert.deepEqual(r.finished.map((t) => t.label), ['Eggs']);
  assert.equal(r.timers[0].status, STATUS.DONE);
  assert.equal(r.timers[0].finishedAt, a.endAt);
  assert.equal(r.timers[1].status, STATUS.RUNNING);
  assert.equal(r.timers[2].status, STATUS.PAUSED);
  // A second check does not report it again.
  assert.equal(reconcile(r.timers, T0 + 31 * MINUTE).finished.length, 0);
});

test('timers survive a JSON round trip (storage) and keep counting', () => {
  const t = createTimer({ label: 'Rest meat', durationMs: 10 * MINUTE }, T0);
  const stored = JSON.parse(JSON.stringify([t]));
  assert.equal(remaining(stored[0], T0 + 3 * MINUTE), 7 * MINUTE);
});

test('add one minute', () => {
  let t = createTimer({ label: 'Pasta', durationMs: 10 * MINUTE }, T0);
  t = addMinute(t, T0 + MINUTE);
  assert.equal(t.endAt, T0 + 11 * MINUTE);
  assert.equal(remaining(t, T0 + MINUTE), 10 * MINUTE);
  let p = addMinute(pause(t, T0 + 2 * MINUTE), T0 + 2 * MINUTE);
  assert.equal(remaining(p, T0), 10 * MINUTE);
  const done = reconcile([createTimer({ label: 'x', durationMs: 1000 }, T0)], T0 + 5000).timers[0];
  const again = addMinute(done, T0 + 5000);
  assert.equal(again.status, STATUS.RUNNING);
  assert.equal(remaining(again, T0 + 5000), MINUTE);
});

test('sort: finished first, then by time left; dismissed hidden', () => {
  const long = createTimer({ label: 'Long', durationMs: 30 * MINUTE }, T0);
  const short = createTimer({ label: 'Short', durationMs: 5 * MINUTE }, T0);
  const paused = pause(createTimer({ label: 'Paused', durationMs: 8 * MINUTE }, T0), T0);
  const finished = createTimer({ label: 'Finished', durationMs: 1000 }, T0);
  const gone = dismiss(createTimer({ label: 'Gone', durationMs: 1000 }, T0));
  const { timers } = reconcile([long, short, paused, finished, gone], T0 + 2000);
  assert.deepEqual(sortTimers(timers, T0 + 2000).map((t) => t.label), ['Finished', 'Short', 'Paused', 'Long']);
  assert.equal(activeCount(timers), 3);
  assert.equal(nextToFinish(timers, T0 + 2000).label, 'Short');
});

test('rename and colour', () => {
  const t = rename(createTimer({ label: 'Timer', durationMs: MINUTE }, T0), '  Oven  ', '#0d9488');
  assert.equal(t.label, 'Oven');
  assert.equal(t.color, '#0d9488');
  assert.equal(rename(t, '').label, 'Oven');
});

test('notification ids are unique ints', () => {
  const a = createTimer({ durationMs: MINUTE }, T0);
  const b = createTimer({ durationMs: MINUTE }, T0, [a]);
  assert.ok(Number.isInteger(a.notificationId) && a.notificationId < 2 ** 31);
  assert.notEqual(a.notificationId, b.notificationId);
});

test('clock formatting and h/m/s input', () => {
  assert.equal(formatClock(271000), '04:31');
  assert.equal(formatClock(3900000), '1:05:00');
  assert.equal(formatClock(-5), '00:00');
  assert.equal(hmsToMs(1, 2, 3), 3723000);
  assert.equal(hmsToMs('', '5', ''), 300000);
});

test('presets match the spec', () => {
  assert.deepEqual(PRESETS.map((p) => [p.label, p.minutes]), [
    ['Preheat oven', 10], ['Rest meat', 10], ['Boil eggs', 9], ['Pasta', 10],
    ['Simmer', 20], ['Dough rise', 60], ['Leave in oven', 5],
  ]);
});

test('ring angles: full, half, empty', () => {
  assert.deepEqual(ringAngles(1), { right: 45, left: 225 });
  assert.deepEqual(ringAngles(0.5), { right: 45, left: 45 });
  assert.deepEqual(ringAngles(0), { right: -135, left: 45 });
  assert.deepEqual(ringAngles(0.25), { right: -45, left: 45 });
});
