// Timer model. A running timer stores its absolute end time (endAt, ms since
// epoch), never a remaining duration, so it keeps counting while the app is
// closed and survives restarts. All functions are pure: they take `now` and
// return new objects.
import { newId } from './recipes.js';

export var STATUS = { RUNNING: 'running', PAUSED: 'paused', DONE: 'done', DISMISSED: 'dismissed' };
export var MINUTE = 60000;

export var PRESETS = [
  { label: 'Preheat oven', minutes: 10 },
  { label: 'Rest meat', minutes: 10 },
  { label: 'Boil eggs', minutes: 9 },
  { label: 'Pasta', minutes: 10 },
  { label: 'Simmer', minutes: 20 },
  { label: 'Dough rise', minutes: 60 },
  { label: 'Leave in oven', minutes: 5, note: 'Check the oven' },
];

var nextNotificationId = 1000 + Math.floor(Math.random() * 1000);

// Android notification ids must be 32-bit ints.
export function makeNotificationId(timers) {
  var used = {};
  (timers || []).forEach(function (t) { used[t.notificationId] = true; });
  while (used[nextNotificationId]) nextNotificationId++;
  return nextNotificationId++;
}

// source: { type: 'standalone' } or { type: 'step', recipeId, recipeName, step }
export function createTimer(opts, now, existing) {
  var duration = Math.max(1000, Math.round(opts.durationMs));
  return {
    id: opts.id || newId('t'),
    label: opts.label || 'Timer',
    note: opts.note || '',
    color: opts.color || null,
    durationMs: duration,
    endAt: now + duration,
    remainingMs: null,
    status: STATUS.RUNNING,
    source: opts.source || { type: 'standalone' },
    notificationId: opts.notificationId || makeNotificationId(existing),
    createdAt: now,
    finishedAt: null,
  };
}

export function remaining(t, now) {
  if (t.status === STATUS.PAUSED) return Math.max(0, t.remainingMs || 0);
  if (t.status === STATUS.RUNNING) return Math.max(0, t.endAt - now);
  return 0;
}

// Fraction of time left, 1 at start and 0 when finished.
export function progress(t, now) {
  if (!(t.durationMs > 0)) return 0;
  return Math.min(1, Math.max(0, remaining(t, now) / t.durationMs));
}

export function pause(t, now) {
  if (t.status !== STATUS.RUNNING) return t;
  return Object.assign({}, t, { status: STATUS.PAUSED, remainingMs: Math.max(0, t.endAt - now), endAt: null });
}

export function resume(t, now) {
  if (t.status !== STATUS.PAUSED) return t;
  return Object.assign({}, t, { status: STATUS.RUNNING, endAt: now + (t.remainingMs || 0), remainingMs: null });
}

export function togglePause(t, now) {
  return t.status === STATUS.PAUSED ? resume(t, now) : pause(t, now);
}

// Add one minute. A finished timer starts again with one minute on it.
export function addMinute(t, now) {
  if (t.status === STATUS.RUNNING) {
    return Object.assign({}, t, { endAt: t.endAt + MINUTE, durationMs: t.durationMs + MINUTE });
  }
  if (t.status === STATUS.PAUSED) {
    return Object.assign({}, t, { remainingMs: (t.remainingMs || 0) + MINUTE, durationMs: t.durationMs + MINUTE });
  }
  return Object.assign({}, t, {
    status: STATUS.RUNNING, endAt: now + MINUTE, durationMs: MINUTE, remainingMs: null, finishedAt: null,
  });
}

export function rename(t, label, color) {
  var patch = { label: String(label || '').trim() || t.label };
  if (color !== undefined) patch.color = color;
  return Object.assign({}, t, patch);
}

export function dismiss(t) {
  return Object.assign({}, t, { status: STATUS.DISMISSED });
}

// Compare every running timer's end time with now. Timers that ran out
// (even while the app was closed) are marked done. Returns the new list and
// the ones that just finished.
export function reconcile(timers, now) {
  var finished = [];
  var list = timers.map(function (t) {
    if (t.status === STATUS.RUNNING && t.endAt <= now) {
      var done = Object.assign({}, t, { status: STATUS.DONE, finishedAt: t.endAt });
      finished.push(done);
      return done;
    }
    return t;
  });
  return { timers: list, finished: finished };
}

export function isActive(t) {
  return t.status === STATUS.RUNNING || t.status === STATUS.PAUSED;
}

export function activeCount(timers) {
  return timers.filter(isActive).length;
}

// Finished timers first (until dismissed), then by time remaining.
// Dismissed timers are left out.
export function sortTimers(timers, now) {
  return timers
    .filter(function (t) { return t.status !== STATUS.DISMISSED; })
    .slice()
    .sort(function (a, b) {
      var ad = a.status === STATUS.DONE ? 0 : 1;
      var bd = b.status === STATUS.DONE ? 0 : 1;
      if (ad !== bd) return ad - bd;
      if (ad === 0) return (a.finishedAt || 0) - (b.finishedAt || 0);
      return remaining(a, now) - remaining(b, now);
    });
}

// The running timer that finishes next, or null.
export function nextToFinish(timers, now) {
  var running = timers.filter(function (t) { return t.status === STATUS.RUNNING; });
  if (!running.length) return null;
  running.sort(function (a, b) { return remaining(a, now) - remaining(b, now); });
  return running[0];
}

function pad(n) { return n < 10 ? '0' + n : String(n); }

// 04:31, 1:05:00
export function formatClock(ms) {
  var total = Math.ceil(Math.max(0, ms) / 1000);
  var h = Math.floor(total / 3600);
  var m = Math.floor((total % 3600) / 60);
  var s = total % 60;
  return h > 0 ? h + ':' + pad(m) + ':' + pad(s) : pad(m) + ':' + pad(s);
}

export function hmsToMs(h, m, s) {
  return ((Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0)) * 1000;
}

// Ring rotation for the transform-only progress ring (see css .ring).
// p is the fraction left. Each half holds a 180° arc rotated into place.
export function ringAngles(p) {
  var deg = Math.min(1, Math.max(0, p)) * 360;
  return { right: Math.min(deg, 180) - 135, left: Math.max(deg, 180) - 135 };
}
