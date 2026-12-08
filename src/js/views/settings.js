// "Settings menu" artboard: Display, Cooking, Timers and alerts, Data.
import { h, clear } from '../ui/dom.js';
import { navHead, section, toggle, stepper } from '../ui/components.js';
import { ACCENTS, accentName, resolveAccent, hexError, normalizeHex } from '../lib/colors.js';
import { exportData, exportFileName, parseImport } from '../lib/data.js';
import { isDark } from '../theme.js';
import { native } from '../native.js';
import { save } from '../store.js';

var APPEARANCE = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System', hint: 'Follow the phone setting' },
];

function labelFor(list, value) {
  for (var i = 0; i < list.length; i++) if (list[i].value === value) return list[i].label;
  return '';
}

function menuRow(label, value, onClick) {
  return h('button.row', { attrs: { type: 'button' }, onclick: onClick }, [
    h('span', { text: label }),
    h('span.row-end', [value, h('span.chev', { text: '›', attrs: { 'aria-hidden': 'true' } })]),
  ]);
}

function plainRow(label, end) {
  return h('div.row', [h('span', { text: label }), end]);
}

function accentSheet(app) {
  var s = app.state.settings;
  var mode = isDark(s) ? 'dark' : 'light';
  var ref = null;
  var custom = normalizeHex(s.accent) ? s.accent : '';
  var swatches = h('div.swatches', { attrs: { role: 'radiogroup', 'aria-label': 'Accent presets' } });
  var hexInput = h('input.input', {
    attrs: { placeholder: '#ea580c', 'aria-label': 'Custom hex colour', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', maxlength: '7' },
    value: custom,
  });
  var err = h('div.field-error', { attrs: { role: 'alert', 'aria-live': 'polite' } });

  function setAccent(v) {
    s.accent = v;
    save('settings', s);
    app.applyTheme();
    drawSwatches();
  }

  function drawSwatches() {
    clear(swatches);
    ACCENTS.forEach(function (a) {
      var on = s.accent === a.id;
      var dot = h('span', { text: on ? '✓' : '' });
      dot.style.background = a[mode];
      swatches.appendChild(h('button.swatch-btn' + (on ? '.on' : ''), {
        attrs: { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-label': a.name },
        onclick: function () { err.textContent = ''; hexInput.value = ''; setAccent(a.id); },
      }, [dot]));
    });
  }
  drawSwatches();

  hexInput.addEventListener('input', function () {
    var v = hexInput.value.trim();
    if (!v) { err.textContent = ''; return; }
    var msg = hexError(v);
    err.textContent = msg;
    if (!msg) setAccent(normalizeHex(v));
  });

  ref = app.ui.openSheet('Accent colour', h('div', [
    swatches,
    h('label.field', { style: 'margin-top: 14px' }, [h('span.field-label', { text: 'Custom hex (3 or 6 digits)' }), hexInput]),
    err,
    h('button.btn', { text: 'Done', attrs: { type: 'button' }, onclick: function () { ref.close(); } }),
  ]), { onClose: function () { app.rerender(); } });
}

function servingsSheet(app) {
  var s = app.state.settings;
  var ref = null;
  ref = app.ui.openSheet('Default servings', h('div', [
    h('p.sheet-text', { text: 'Used for new recipes.' }),
    stepper('Servings', s.defaultServings, function (v) { s.defaultServings = v; save('settings', s); }, 1, 24),
    h('button.btn', { text: 'Done', attrs: { type: 'button' }, style: 'margin-top: 16px', onclick: function () { ref.close(); } }),
  ]), { onClose: function () { app.rerender(); } });
}

function importFile(app) {
  var st = app.state;
  var input = h('input', { attrs: { type: 'file', accept: 'application/json,.json' }, style: 'display: none' });
  input.addEventListener('change', function () {
    var file = input.files && input.files[0];
    input.remove();
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try {
        data = parseImport(String(reader.result));
      } catch (e) {
        app.ui.toast(e.message);
        return;
      }
      app.ui.confirm(
        'Replace your data?',
        'Import ' + data.recipes.length + ' recipes, ' + data.pantry.length + ' pantry items and ' + data.shopping.length + ' shopping items. This replaces what is in the app now.',
        'Import',
        function () {
          st.recipes = data.recipes;
          st.pantry = data.pantry;
          st.shopping = data.shopping;
          ['recipes', 'pantry', 'shopping'].forEach(function (k) { app.persist(k); });
          Object.keys(data.settings).forEach(function (k) {
            if (Object.prototype.hasOwnProperty.call(st.settings, k)) st.settings[k] = data.settings[k];
          });
          save('settings', st.settings);
          app.applyTheme();
          app.ui.toast('Data imported');
          app.rerender();
        }
      );
    };
    reader.onerror = function () { app.ui.toast('Could not read that file.'); };
    reader.readAsText(file);
  });
  document.body.appendChild(input);
  input.click();
}

function exportFile(app) {
  var st = app.state;
  var json = exportData({ recipes: st.recipes, pantry: st.pantry, shopping: st.shopping, settings: st.settings }, Date.now());
  native.saveFile(exportFileName(Date.now()), json).then(function (ok) {
    app.ui.toast(ok ? 'Export saved' : 'Export cancelled');
  });
}

export function settingsView(app) {
  var st = app.state;
  var s = st.settings;
  var mode = isDark(s) ? 'dark' : 'light';

  function set(key, value, rerender) {
    s[key] = value;
    save('settings', s);
    if (key === 'reduceMotion' || key === 'appearance') app.applyTheme();
    if (rerender) app.rerender();
  }

  var swatch = h('span.swatch');
  swatch.style.background = resolveAccent(s.accent, mode);

  var perm = st.notifPermission;
  var permText = perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Not allowed' : native.isApp() ? 'Asked on first timer' : 'Only in the app';
  var permEl = h('span', { text: permText, style: 'font-size: 14px; color: ' + (perm === 'granted' ? 'var(--ok-text)' : perm === 'denied' ? 'var(--bad-text)' : 'var(--muted)') });

  var battery = native.isIgnoringBatteryOptimizations();

  var volume = h('input', {
    attrs: { type: 'range', min: '0', max: '100', step: '5', 'aria-label': 'Timer volume' },
    value: String(Math.round(s.volume * 100)),
    onchange: function (e) { set('volume', Number(e.target.value) / 100); },
  });

  var body = h('div.view-body', [
    navHead('Settings', app.back, null, true),
    h('div', { style: 'height: 6px' }),

    section('Display'),
    h('div.list-card', [
      menuRow('Appearance', h('span.row-value', { text: labelFor(APPEARANCE, s.appearance) }), function () {
        app.ui.choice('Appearance', APPEARANCE, s.appearance, function (v) { set('appearance', v, true); });
      }),
      menuRow('Accent colour', h('span.row-end', [swatch, h('span.row-value', { text: accentName(s.accent) })]), function () { accentSheet(app); }),
      plainRow('Reduce motion', toggle(s.reduceMotion, 'Reduce motion', function (v) { set('reduceMotion', v); })),
    ]),

    section('Cooking'),
    h('div.list-card', [
      menuRow('Default servings', h('span.row-value', { text: String(s.defaultServings) }), function () { servingsSheet(app); }),
      menuRow('Units', h('span.row-value', { text: s.units === 'us' ? 'US' : 'Metric' }), function () {
        app.ui.choice('Units', [{ value: 'metric', label: 'Metric', hint: 'g, kg, ml, l' }, { value: 'us', label: 'US', hint: 'oz, lb, tsp, tbsp, cup' }], s.units, function (v) { set('units', v, true); });
      }),
    ]),

    section('Timers and alerts'),
    h('div.list-card', [
      plainRow('Timer sound', toggle(s.sound, 'Timer sound', function (v) { set('sound', v, true); })),
      s.sound ? plainRow('Volume', volume) : null,
      plainRow('Vibrate', toggle(s.vibrate, 'Vibrate', function (v) { set('vibrate', v); })),
      native.hasBridge()
        ? menuRow('Background notifications', permEl, function () {
          if (perm === 'granted') native.openNotificationSettings();
          else if (!st.hints.notifAsked && native.sdkInt() >= 33) {
            st.hints.notifAsked = true;
            save('hints', st.hints);
            native.requestPermission().then(function (p) { st.notifPermission = p; app.rerender(); });
          } else native.openNotificationSettings();
        })
        : plainRow('Background notifications', permEl),
      native.hasBridge() ? menuRow('Battery optimisation', h('span.row-value', { text: battery === true ? 'Off' : 'On' }), function () { native.openBatterySettings(); }) : null,
    ]),

    section('Data'),
    h('div.list-card', [
      menuRow('Export recipes and pantry', null, function () { exportFile(app); }),
      menuRow('Import from file', null, function () { importFile(app); }),
    ]),

    h('div.version', { text: 'Pantry Chef 0.1.0' }),
  ]);

  return { el: h('div.view', [body]) };
}
