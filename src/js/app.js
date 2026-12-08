// Pantry Chef: app shell. Holds the state, routes between screens, runs the
// timer clock and raises timer alerts.
import { h, clear } from './ui/dom.js';
import { load, save } from './store.js';
import { applyTheme, motionReduced, watchSystemTheme, setCookBars } from './theme.js';
import { native } from './native.js';
import { installUnlock, unlockAudio, startAlert, stopAlert, playClick } from './audio.js';
import { initOverlays, popOverlay, overlayCount, dropAllOverlays, openSheet, openAlert, confirmDialog, choiceSheet, actionSheet, toast } from './ui/overlays.js';
import { ring, updateLive } from './ui/components.js';
import {
  createTimer, reconcile, pause, resume, addMinute, rename, dismiss, activeCount, STATUS,
} from './lib/timers.js';
import { libraryView } from './views/library.js';
import { recipeView } from './views/recipe.js';
import { editorView } from './views/editor.js';
import { cookView } from './views/cook.js';
import { timersView } from './views/timers.js';
import { pantryView } from './views/pantry.js';
import { shoppingView } from './views/shopping.js';
import { settingsView } from './views/settings.js';

var VIEWS = {
  recipes: libraryView,
  pantry: pantryView,
  shopping: shoppingView,
  timers: timersView,
  recipe: recipeView,
  edit: editorView,
  cook: cookView,
  settings: settingsView,
};

var TABS = [
  { id: 'recipes', label: 'Recipes' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'timers', label: 'Timers' },
];

var state = load();
var route = { name: 'recipes', params: {} };
var routeStack = [];
var current = null;
var seen = {};
var pendingTab = null;
var pendingAfter = null;
var alertRef = null;
var wakeLock = null;
var wantAwake = false;
var lastBadge = null;

function timersById() {
  var map = {};
  state.timers.forEach(function (t) { map[t.id] = t; });
  return map;
}

function sourceText(t) {
  if (t.source && t.source.type === 'step') return t.source.recipeName + ' · Step ' + t.source.step;
  return t.note || '';
}

// ---------- Rendering ----------

function build() {
  var make = VIEWS[route.name] || libraryView;
  return make(app, route.params);
}

function render(dir) {
  seen = {};
  var host = document.getElementById('views');
  if (current && current.onLeave) current.onLeave();
  var v = build();
  clear(host);
  host.appendChild(v.el);
  if (dir && !motionReduced()) v.el.classList.add(dir === 'forward' ? 'enter-forward' : dir === 'back' ? 'enter-back' : 'enter-fade');
  current = v;
  if (v.onEnter) v.onEnter();
  renderTabbar();
  tick();
}

// Rebuild the current screen in place, keeping its scroll position.
function rerender() {
  if (!current) return;
  var host = document.getElementById('views');
  var body = current.el.querySelector('.view-body');
  var top = body ? body.scrollTop : 0;
  var v = build();
  clear(host);
  host.appendChild(v.el);
  var nb = v.el.querySelector('.view-body');
  if (nb) nb.scrollTop = top;
  v.onLeave = v.onLeave || current.onLeave;
  current = v;
  renderTabbar();
  tick();
}

function renderTabbar() {
  var bar = document.getElementById('tabbar');
  var hidden = routeStack.length > 0;
  bar.classList.toggle('hidden', hidden);
  if (hidden) return;
  clear(bar);
  var count = activeCount(state.timers);
  lastBadge = count;
  TABS.forEach(function (t) {
    var on = route.name === t.id;
    bar.appendChild(h('button.tab' + (on ? '.active' : ''), {
      attrs: { type: 'button', 'aria-current': on ? 'page' : null },
      onclick: function () { if (!on) go(t.id); },
    }, [
      t.label,
      t.id === 'timers' && count > 0 ? h('span.tab-badge', { text: String(count), attrs: { 'aria-label': count + ' active' } }) : null,
    ]));
  });
}

// ---------- Navigation ----------

function tabIndex(name) {
  for (var i = 0; i < TABS.length; i++) if (TABS[i].id === name) return i;
  return -1;
}

function go(tab) {
  var from = tabIndex(route.name);
  var to = tabIndex(tab);
  route = { name: tab, params: {} };
  render(from < 0 || to < 0 ? 'fade' : to > from ? 'forward' : 'back');
}

function push(name, params) {
  routeStack.push(route);
  route = { name: name, params: params || {} };
  history.pushState({ route: routeStack.length }, '');
  render('forward');
}

// Swap the current pushed screen for another, keeping the history depth.
function replace(name, params) {
  route = { name: name, params: params || {} };
  render('fade');
}

function back() {
  if (routeStack.length || overlayCount()) history.back();
}

// Jump straight to a tab from anywhere (e.g. a notification tap), then
// run after().
function resetTo(tab, after) {
  var n = overlayCount() + routeStack.length;
  if (!n) {
    if (route.name !== tab) go(tab);
    if (after) after();
    return;
  }
  pendingTab = tab;
  pendingAfter = after || null;
  history.go(-n);
}

window.addEventListener('popstate', function () {
  if (pendingTab) {
    dropAllOverlays(true);
    alertRef = null;
    routeStack = [];
    route = { name: pendingTab, params: {} };
    pendingTab = null;
    render('fade');
    var after = pendingAfter;
    pendingAfter = null;
    if (after) after();
    return;
  }
  if (overlayCount()) {
    popOverlay();
    return;
  }
  if (routeStack.length) {
    route = routeStack.pop();
    render('back');
  }
});

// ---------- List animations ----------

// Items fade and rise in the first time they appear on a screen.
function enter(el, key, index) {
  if (!seen[key]) {
    seen[key] = true;
    el.classList.add('enter');
    el.style.animationDelay = Math.min(index || 0, 8) * 30 + 'ms';
  }
  return el;
}

// Shrink an element out, then run done().
function leave(el, done) {
  if (!el || motionReduced()) { done(); return; }
  var finished = false;
  var finish = function () { if (!finished) { finished = true; done(); } };
  el.classList.add('leaving');
  el.addEventListener('animationend', finish);
  setTimeout(finish, 320);
}

// ---------- Timers ----------

function scheduleFor(t) {
  if (t.status === STATUS.RUNNING) native.scheduleTimer(t, sourceText(t) || 'Your Pantry Chef timer has finished.');
  else native.cancelTimer(t);
}

function startTimer(opts) {
  unlockAudio();
  var now = Date.now();
  var t = createTimer(opts, now, state.timers);
  state.timers.push(t);
  save('timers', state.timers);
  scheduleFor(t);
  firstTimerChecks();
  rerender();
  return t;
}

function updateTimer(id, change) {
  var now = Date.now();
  var updated = null;
  state.timers = state.timers.map(function (t) {
    if (t.id !== id) return t;
    updated = change(t, now);
    return updated;
  });
  if (!updated) return;
  if (updated.status === STATUS.DISMISSED) {
    state.timers = state.timers.filter(function (t) { return t.id !== id; });
    native.cancelTimer(updated);
    native.clearDelivered([updated.notificationId]);
  } else {
    scheduleFor(updated);
  }
  save('timers', state.timers);
  rerender();
}

var timerActions = {
  toggle: function (id) {
    updateTimer(id, function (t, now) { return t.status === STATUS.PAUSED ? resume(t, now) : pause(t, now); });
  },
  addMinute: function (id) {
    updateTimer(id, function (t, now) { return Object.assign(addMinute(t, now), { alerted: false }); });
  },
  rename: function (id, label, color) {
    updateTimer(id, function (t) { return rename(t, label, color); });
  },
  dismiss: function (id) {
    updateTimer(id, function (t) { return dismiss(t); });
  },
  cancel: function (id) {
    updateTimer(id, function (t) { return dismiss(t); });
  },
};

// On Android 13+ ask for notification permission the first time a timer
// starts. Then, once, suggest turning off battery optimisation (ColorOS
// and other skins can stop background alarms).
function firstTimerChecks() {
  if (!state.hints.notifAsked) {
    state.hints.notifAsked = true;
    save('hints', state.hints);
    native.requestPermission().then(function (result) {
      state.notifPermission = result;
      if (result === 'denied') {
        state.hints.notifDenied = true;
        save('hints', state.hints);
        showNotificationsOff();
      } else {
        maybeBatteryHint();
      }
      rerender();
    });
  } else {
    maybeBatteryHint();
  }
}

function showNotificationsOff() {
  var ref = null;
  ref = openSheet('Notifications are off', h('div', [
    h('p.sheet-text', { text: 'Timers will only alert while Pantry Chef is open. To get alerts when the app is in the background or closed, allow notifications in the app settings.' }),
    h('button.btn', { text: 'Open app settings', attrs: { type: 'button' }, onclick: function () { native.openNotificationSettings(); ref.close(); } }),
    h('button.btn.secondary', { text: 'Not now', attrs: { type: 'button' }, onclick: function () { ref.close(); } }),
  ]));
}

function maybeBatteryHint() {
  if (state.hints.batteryHint || !native.hasBridge()) return;
  state.hints.batteryHint = true;
  save('hints', state.hints);
  if (native.isIgnoringBatteryOptimizations() === true) return;
  var ref = null;
  ref = openSheet('Keep timers reliable', h('div', [
    h('p.sheet-text', { text: 'Some phones, such as Oppo and Realme with ColorOS, stop apps in the background to save battery. That can delay timer alerts. Turn off battery optimisation for Pantry Chef so alerts arrive on time.' }),
    h('button.btn', { text: 'Open battery settings', attrs: { type: 'button' }, onclick: function () { native.openBatterySettings(); ref.close(); } }),
    h('button.btn.secondary', { text: 'Got it', attrs: { type: 'button' }, onclick: function () { ref.close(); } }),
  ]));
}

function unalertedDone() {
  return state.timers.filter(function (t) { return t.status === STATUS.DONE && !t.alerted; });
}

function handleFinished(finished, now) {
  var fresh = finished.filter(function (t) { return now - t.endAt < 5000; });
  var dnd = native.isDoNotDisturb();
  if (fresh.length && !dnd) {
    if (state.settings.sound) startAlert(state.settings.volume);
    if (state.settings.vibrate) native.vibrate([0, 400, 200, 400, 200, 700]);
  }
  showTimerAlert();
  rerender();
}

function showTimerAlert() {
  var done = unalertedDone();
  if (!done.length) {
    if (alertRef) alertRef.close();
    return;
  }
  var now = Date.now();
  var content = h('div', [
    ring(done[0], now, 'mid', false),
    h('h2.alert-title', { text: done.length === 1 ? 'Timer done' : done.length + ' timers done' }),
    h('div.alert-list', done.map(function (t) {
      return h('div.alert-item', [
        h('div', [h('div', { text: t.label }), sourceText(t) ? h('div.sub', { text: sourceText(t) }) : null]),
        h('button', {
          text: '+1 min',
          attrs: { type: 'button', 'aria-label': 'Add one minute to ' + t.label },
          onclick: function () { timerActions.addMinute(t.id); showTimerAlert(); },
        }),
      ]);
    })),
    h('button.btn', { text: 'Done', attrs: { type: 'button' }, onclick: acknowledgeAlert }),
  ]);
  if (alertRef) {
    var panel = alertRef.panel;
    clear(panel);
    panel.appendChild(content);
    return;
  }
  alertRef = openAlert(content, {
    onClose: function () {
      alertRef = null;
      stopAlert();
      markAlerted();
      rerender();
    },
  });
}

function markAlerted() {
  var ids = [];
  state.timers = state.timers.map(function (t) {
    if (t.status === STATUS.DONE && !t.alerted) {
      ids.push(t.notificationId);
      return Object.assign({}, t, { alerted: true });
    }
    return t;
  });
  save('timers', state.timers);
  native.clearDelivered(ids);
}

// "Done" (or back): stop the sound and mark the finished timers as seen.
// They stay at the top of the Timers list until dismissed there.
function acknowledgeAlert() {
  stopAlert();
  if (alertRef) alertRef.close();
  else { markAlerted(); rerender(); }
}

// The clock: compare end times with now, raise alerts, refresh countdowns.
function tick() {
  var now = Date.now();
  var r = reconcile(state.timers, now);
  if (r.finished.length) {
    state.timers = r.timers;
    save('timers', state.timers);
    handleFinished(r.finished, now);
    return;
  }
  var byId = timersById();
  if (current) {
    if (current.update) current.update(now, byId);
    else updateLive(current.el, byId, now);
  }
  updateLive(document.getElementById('overlays'), byId, now);
  var count = activeCount(state.timers);
  if (count !== lastBadge && !routeStack.length) renderTabbar();
}

// ---------- Screen wake ----------

function requestWakeLock() {
  if (!wantAwake || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try {
    navigator.wakeLock.request('screen').then(function (lock) { wakeLock = lock; }, function () { /* not allowed */ });
  } catch (e) { /* not supported */ }
}

function keepAwake(on) {
  wantAwake = on;
  native.keepScreenOn(on);
  setCookBars(on);
  if (on) requestWakeLock();
  else if (wakeLock) {
    try { wakeLock.release(); } catch (e) { /* already released */ }
    wakeLock = null;
  }
}

// ---------- App API for the screens ----------

var app = {
  state: state,
  get route() { return route; },
  commit: function (key) { save(key, state[key]); rerender(); },
  persist: function (key) { save(key, state[key]); },
  rerender: rerender,
  push: push,
  replace: replace,
  back: back,
  go: go,
  resetTo: resetTo,
  enter: enter,
  leave: leave,
  startTimer: startTimer,
  timer: timerActions,
  sourceText: sourceText,
  keepAwake: keepAwake,
  applyTheme: function () { applyTheme(state.settings); },
  ui: { openSheet: openSheet, confirm: confirmDialog, choice: choiceSheet, actions: actionSheet, toast: toast },
  showNotificationsOff: showNotificationsOff,
};

// ---------- Start ----------

function onResume() {
  tick();
  native.permissionState().then(function (p) {
    if (p !== state.notifPermission) {
      state.notifPermission = p;
      rerender();
    }
  });
  if (unalertedDone().length) {
    if (route.name !== 'cook') resetTo('timers', showTimerAlert);
    else showTimerAlert();
  }
  requestWakeLock();
}

function hideSplash(started) {
  var splash = document.getElementById('splash');
  if (!splash) return;
  var elapsed = Date.now() - started;
  var wait = motionReduced() ? 0 : Math.max(0, 1500 - elapsed);
  setTimeout(function () {
    if (motionReduced()) { splash.remove(); return; }
    splash.classList.add('hide');
    setTimeout(function () { if (splash.parentNode) splash.remove(); }, 400);
  }, Math.min(wait, 2600));
}

function start() {
  var started = window.performance && performance.timing ? performance.timing.navigationStart || Date.now() : Date.now();
  // Never keep the splash longer than 3 seconds, whatever happens below.
  setTimeout(function () { var s = document.getElementById('splash'); if (s) s.remove(); }, 3000);

  applyTheme(state.settings);
  initOverlays();
  installUnlock();

  // A single short click for button taps when sound is on.
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (b && state.settings.sound) playClick(state.settings.volume);
  }, true);

  watchSystemTheme(rerender);

  // Timers that finished while the app was closed are marked done now.
  var r = reconcile(state.timers, Date.now());
  state.timers = r.timers;
  save('timers', state.timers);
  // Make sure every running timer has its notification scheduled.
  state.timers.forEach(function (t) { if (t.status === STATUS.RUNNING) scheduleFor(t); });
  if (unalertedDone().length) route = { name: 'timers', params: {} };

  render(null);
  hideSplash(started);
  if (unalertedDone().length) setTimeout(showTimerAlert, 1700);

  native.permissionState().then(function (p) { state.notifPermission = p; rerender(); });
  native.onNotificationTap(function () { resetTo('timers', showTimerAlert); });

  setInterval(tick, 250);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') onResume();
  });
  window.addEventListener('focus', tick);
}

start();
