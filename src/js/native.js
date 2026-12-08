// Bridges to the platform.
// - Tauri notification plugin (window.__TAURI__): schedules a native
//   notification at each timer's end time, so the alert fires even when the
//   app is in the background or closed.
// - window.PantryNative (MainActivity.kt): keep screen on, system bar colours,
//   settings screens, Do Not Disturb, battery optimisation, vibration and
//   the "Save as" picker for exports.
// Every call fails silently in a plain browser, where neither exists.

var CHANNEL_ID = 'timers';
var channelReady = null;

function tauri() {
  return window.__TAURI__ && window.__TAURI__.core ? window.__TAURI__.core : null;
}

function bridge() {
  return window.PantryNative || null;
}

function invoke(cmd, args) {
  var t = tauri();
  if (!t) return Promise.reject(new Error('Not running in the app'));
  return t.invoke(cmd, args || {});
}

function quiet(p) {
  return p.catch(function () { return null; });
}

function callBridge(name, args, fallback) {
  var b = bridge();
  if (!b || typeof b[name] !== 'function') return fallback;
  try {
    return b[name].apply(b, args || []);
  } catch (e) {
    return fallback;
  }
}

function ensureChannel() {
  if (!channelReady) {
    channelReady = quiet(invoke('plugin:notification|create_channel', {
      id: CHANNEL_ID,
      name: 'Timers',
      description: 'Alerts when a kitchen timer finishes',
      importance: 4, // high: sound and heads-up
      visibility: 1, // public: show on the lock screen
      vibration: true,
      lights: true,
    }));
  }
  return channelReady;
}

export var native = {
  isApp: function () { return !!tauri(); },
  hasBridge: function () { return !!bridge(); },

  sdkInt: function () { return callBridge('sdkInt', [], 0); },

  // ---- Notifications ----

  // 'granted', 'denied' or 'unknown' (plain browser).
  permissionState: function () {
    if (!tauri()) return Promise.resolve('unknown');
    if (bridge()) {
      return Promise.resolve(callBridge('notificationsEnabled', [], true) ? 'granted' : 'denied');
    }
    return quiet(invoke('plugin:notification|is_permission_granted')).then(function (g) {
      return g === true ? 'granted' : g === false ? 'denied' : 'unknown';
    });
  },

  // Shows the system prompt on Android 13+. On Android 9 to 12 the
  // permission is granted at install, so this resolves 'granted' at once.
  requestPermission: function () {
    if (!tauri()) return Promise.resolve('unknown');
    return quiet(invoke('plugin:notification|request_permission')).then(function (r) {
      if (r === 'granted' || r === 'denied') return r;
      return native.permissionState();
    });
  },

  scheduleTimer: function (timer, body) {
    if (!tauri() || timer.status !== 'running') return Promise.resolve();
    var id = timer.notificationId;
    return ensureChannel()
      .then(function () { return quiet(invoke('plugin:notification|cancel', { notifications: [id] })); })
      .then(function () {
        return quiet(invoke('plugin:notification|notify', {
          options: {
            id: id,
            channelId: CHANNEL_ID,
            title: timer.label + ' is done',
            body: body || 'Your Pantry Chef timer has finished.',
            autoCancel: true,
            schedule: { at: { date: new Date(timer.endAt).toISOString(), repeating: false, allowWhileIdle: true } },
          },
        }));
      });
  },

  cancelTimer: function (timer) {
    if (!tauri()) return Promise.resolve();
    return quiet(invoke('plugin:notification|cancel', { notifications: [timer.notificationId] }));
  },

  // Remove a delivered notification from the shade (after the in-app
  // alert has been seen).
  clearDelivered: function (ids) {
    if (!tauri() || !ids.length) return Promise.resolve();
    return quiet(invoke('plugin:notification|remove_active', {
      notifications: ids.map(function (id) { return { id: id }; }),
    }));
  },

  // Called when the user taps a timer notification.
  onNotificationTap: function (cb) {
    var t = tauri();
    if (!t || typeof t.addPluginListener !== 'function') return;
    quiet(Promise.resolve().then(function () {
      return t.addPluginListener('notification', 'actionPerformed', cb);
    }));
  },

  // ---- Device ----

  keepScreenOn: function (on) { callBridge('keepScreenOn', [!!on]); },
  setSystemBars: function (color, darkIcons) { callBridge('setSystemBars', [color, !!darkIcons]); },
  isDoNotDisturb: function () { return callBridge('isDoNotDisturb', [], false); },
  isIgnoringBatteryOptimizations: function () { return callBridge('isIgnoringBatteryOptimizations', [], null); },
  openNotificationSettings: function () { callBridge('openNotificationSettings', []); },
  openAppSettings: function () { callBridge('openAppSettings', []); },
  openBatterySettings: function () { callBridge('openBatterySettings', []); },

  vibrate: function (pattern) {
    if (bridge()) {
      callBridge('vibrate', [pattern.join(',')]);
      return;
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) { /* not allowed */ }
    }
  },

  // ---- Files ----

  // Save text through the system "Save as" picker. Resolves true when saved.
  saveFile: function (fileName, text) {
    if (bridge() && typeof bridge().exportFile === 'function') {
      return new Promise(function (resolve) {
        window.PantryNativeCallbacks = window.PantryNativeCallbacks || {};
        window.PantryNativeCallbacks.onExport = function (ok) { resolve(!!ok); };
        callBridge('exportFile', [fileName, text]);
      });
    }
    // Browser fallback: download link.
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
      return Promise.resolve(true);
    } catch (e) {
      return Promise.resolve(false);
    }
  },
};
