// "Timers" artboard: running timers with rings, quick-start presets,
// custom timer, rename and colour.
import { h, clear } from '../ui/dom.js';
import { ring, section, navHead } from '../ui/components.js';
import { PRESETS, sortTimers, hmsToMs, STATUS, MINUTE } from '../lib/timers.js';
import { ACCENTS } from '../lib/colors.js';
import { isDark } from '../theme.js';
import { native } from '../native.js';

function colourPicker(selected, onPick, settings) {
  var mode = isDark(settings) ? 'dark' : 'light';
  var host = h('div.swatches', { attrs: { role: 'radiogroup', 'aria-label': 'Timer colour' } });
  var options = [{ value: null, name: 'Accent' }].concat(ACCENTS.map(function (a) { return { value: a[mode], name: a.name }; }));
  function draw() {
    clear(host);
    options.forEach(function (o) {
      var on = o.value === selected;
      var dot = h('span', { text: on ? '✓' : '' });
      if (o.value) dot.style.background = o.value;
      host.appendChild(h('button.swatch-btn' + (on ? '.on' : '') + (o.value ? '' : '.none'), {
        attrs: { type: 'button', role: 'radio', 'aria-checked': on ? 'true' : 'false', 'aria-label': o.name },
        onclick: function () { selected = o.value; onPick(o.value); draw(); },
      }, [dot]));
    });
  }
  draw();
  return host;
}

function customTimerSheet(app) {
  var ref = null;
  var color = null;
  var label = h('input.input', { attrs: { placeholder: 'Custom timer', 'aria-label': 'Timer label', maxlength: '40' } });
  function num(name, max) {
    return h('input', {
      attrs: { type: 'number', inputmode: 'numeric', min: '0', max: String(max), placeholder: '00', 'aria-label': name },
      onfocus: function (e) { e.target.select(); },
    });
  }
  var hh = num('Hours', 23);
  var mm = num('Minutes', 59);
  var ss = num('Seconds', 59);
  var err = h('div.field-error', { attrs: { role: 'alert' } });
  var body = h('div', [
    h('label.field', [h('span.field-label', { text: 'Label' }), label]),
    h('div.hms', [
      h('label', [hh, h('span.unit', { text: 'hours' })]),
      h('span.colon', { text: ':' }),
      h('label', [mm, h('span.unit', { text: 'min' })]),
      h('span.colon', { text: ':' }),
      h('label', [ss, h('span.unit', { text: 'sec' })]),
    ]),
    h('div.field', [h('span.field-label', { text: 'Colour' }), colourPicker(null, function (c) { color = c; }, app.state.settings)]),
    err,
    h('button.btn.tall', {
      text: 'Start timer',
      attrs: { type: 'button' },
      onclick: function () {
        var ms = hmsToMs(hh.value, mm.value, ss.value);
        if (ms < 1000) { err.textContent = 'Enter a time of at least one second.'; return; }
        if (ms > 24 * 3600 * 1000) { err.textContent = 'Timers can run for up to 24 hours.'; return; }
        app.startTimer({ label: label.value.trim() || 'Timer', durationMs: ms, color: color });
        ref.close();
      },
    }),
  ]);
  ref = app.ui.openSheet('Custom timer', body);
}

function editTimerSheet(app, t) {
  var ref = null;
  var color = t.color || null;
  var label = h('input.input', { attrs: { 'aria-label': 'Timer label', maxlength: '40' }, value: t.label });
  ref = app.ui.openSheet('Edit timer', h('div', [
    h('label.field', [h('span.field-label', { text: 'Label' }), label]),
    h('div.field', [h('span.field-label', { text: 'Colour' }), colourPicker(color, function (c) { color = c; }, app.state.settings)]),
    h('button.btn.tall', {
      text: 'Save',
      attrs: { type: 'button' },
      onclick: function () { app.timer.rename(t.id, label.value, color); ref.close(); },
    }),
  ]));
}

export function timersView(app, params) {
  var st = app.state;
  var now = Date.now();
  var list = sortTimers(st.timers, now);

  function card(t, i) {
    var expanded = params.expanded === t.id || t.status === STATUS.DONE;
    var sub = t.status === STATUS.DONE ? 'Done'
      : t.status === STATUS.PAUSED ? 'Paused'
        : app.sourceText(t) || 'Running';
    var el = h('div.timer-card' + (t.status === STATUS.PAUSED ? '.paused' : t.status === STATUS.DONE ? '.done' : ''));
    var main = h('button.timer-main', {
      attrs: { type: 'button', 'aria-expanded': expanded ? 'true' : 'false', 'aria-label': t.label + ', ' + sub },
      onclick: function () {
        if (t.status === STATUS.DONE) return;
        params.expanded = params.expanded === t.id ? null : t.id;
        app.rerender();
      },
    }, [
      ring(t, now, null, false),
      h('div.timer-info', [h('div.timer-label', { text: t.label }), h('div.timer-sub', { text: sub })]),
      h('div.timer-time', { data: { clock: t.id } }),
    ]);
    el.appendChild(main);
    if (expanded) {
      var acts;
      if (t.status === STATUS.DONE) {
        acts = [
          h('button.act', { text: '+1 min', attrs: { type: 'button' }, onclick: function () { app.timer.addMinute(t.id); } }),
          h('button.act.primary', { text: 'Dismiss', attrs: { type: 'button' }, onclick: function () { app.leave(el, function () { app.timer.dismiss(t.id); }); } }),
        ];
      } else {
        acts = [
          h('button.act.primary', { text: t.status === STATUS.PAUSED ? 'Resume' : 'Pause', attrs: { type: 'button' }, onclick: function () { app.timer.toggle(t.id); } }),
          h('button.act', { text: '+1 min', attrs: { type: 'button' }, onclick: function () { app.timer.addMinute(t.id); } }),
          h('button.act', { text: 'Edit', attrs: { type: 'button' }, onclick: function () { editTimerSheet(app, t); } }),
          h('button.act', { text: 'Cancel', attrs: { type: 'button', 'aria-label': 'Cancel timer ' + t.label }, onclick: function () { app.leave(el, function () { params.expanded = null; app.timer.cancel(t.id); }); } }),
        ];
      }
      el.appendChild(h('div.timer-actions', acts));
    }
    return app.enter(el, t.id, i);
  }

  var notices = [];
  if (st.notifPermission === 'denied') {
    notices.push(h('div.notice', [
      'Notifications are off, so timers will only alert while Pantry Chef is open.',
      h('div.notice-actions', [h('button.link-btn', { text: 'Open app settings', attrs: { type: 'button' }, onclick: function () { native.openNotificationSettings(); } })]),
    ]));
  }

  var head = params.pushed
    ? navHead('Timers', app.back, null, true)
    : h('div.page-head', [h('h1.page-title', { text: 'Timers' })]);

  var presets = h('div.preset-grid', PRESETS.map(function (p) {
    return h('button.preset', {
      attrs: { type: 'button', 'aria-label': 'Start ' + p.label + ', ' + p.minutes + ' minutes' },
      onclick: function () { app.startTimer({ label: p.label, durationMs: p.minutes * MINUTE, note: p.note || '' }); },
    }, [p.label + ' ' + p.minutes + 'm']);
  }));

  var body = h('div.view-body', [
    head,
    notices,
    list.length ? section('Running') : null,
    list.map(card),
    list.length ? null : h('p.hint', { text: 'No timers running. Start one below.', style: 'text-align: left; margin-top: 18px' }),
    section('Quick start'),
    presets,
    h('button.btn.tall', { text: '+ Custom timer', attrs: { type: 'button' }, onclick: function () { customTimerSheet(app); } }),
  ]);

  return { el: h('div.view', [body]) };
}
