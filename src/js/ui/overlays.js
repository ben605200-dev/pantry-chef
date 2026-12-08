// Bottom sheets, dialogs and the toast. Each open overlay adds a history
// entry, so the Android back button closes it.
import { h } from './dom.js';
import { motionReduced } from '../theme.js';

var host = null;
var stack = [];
var queue = [];       // overlays waiting for a pending history.back()
var pendingBack = 0;  // overlay closes whose popstate has not arrived yet
var toastTimer = null;

export function initOverlays() {
  host = document.getElementById('overlays');
}

export function overlayCount() {
  return stack.length;
}

function attach(entry) {
  stack.push(entry);
  host.appendChild(entry.el);
  history.pushState({ overlay: stack.length }, '');
  if (entry.focus) setTimeout(function () { entry.focus.focus(); }, 300);
}

function goBack() {
  pendingBack++;
  history.back();
}

// Overlays opened while a close is still in flight wait for its popstate,
// so that popstate cannot close the new overlay by mistake.
function mount(kind, content, opts) {
  var o = opts || {};
  var scrim = h('div.scrim', { onclick: function () { if (!o.modal) closeTop(); } });
  var panel = kind === 'sheet'
    ? h('div.sheet', { attrs: { role: 'dialog', 'aria-modal': 'true' } }, [h('div.sheet-grip'), content])
    : h('div.' + kind, { attrs: { role: kind === 'alert' ? 'alertdialog' : 'dialog', 'aria-modal': 'true' } }, [content]);
  var el = h('div.overlay' + (kind === 'sheet' ? '' : '.center'), [scrim, panel]);
  var entry = { el: el, onClose: o.onClose, kind: kind, focus: o.autofocus ? panel.querySelector('input, select, textarea') : null };
  if (pendingBack > 0) queue.push(entry);
  else attach(entry);
  return {
    el: el,
    panel: panel,
    close: function () {
      var q = queue.indexOf(entry);
      if (q >= 0) {
        queue.splice(q, 1);
        if (entry.onClose) entry.onClose();
      } else if (stack.indexOf(entry) >= 0) {
        goBack();
      }
    },
  };
}

// Called from the popstate handler: removes the top overlay.
export function popOverlay() {
  if (pendingBack > 0) pendingBack--;
  var entry = stack.pop();
  if (entry) {
    var el = entry.el;
    var done = function () { if (el.parentNode) el.parentNode.removeChild(el); };
    if (motionReduced()) done();
    else {
      el.classList.add('closing');
      setTimeout(done, 230);
    }
    if (entry.onClose) entry.onClose();
  }
  if (pendingBack === 0) {
    while (queue.length) attach(queue.shift());
  }
  return !!entry;
}

// Remove every overlay at once, without touching history (the caller has
// already moved history back). silent: skip the onClose callbacks.
export function dropAllOverlays(silent) {
  pendingBack = 0;
  queue = [];
  while (stack.length) {
    var entry = stack.pop();
    if (entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
    if (entry.onClose && !silent) entry.onClose();
  }
}

export function closeTop() {
  if (stack.length) goBack();
}

export function openSheet(title, body, opts) {
  return mount('sheet', h('div', [title ? h('h2.sheet-title', { text: title }) : null, body]), opts);
}

export function openAlert(content, opts) {
  return mount('alert', content, Object.assign({ modal: true }, opts || {}));
}

// onConfirm runs after the dialog has closed (its history entry is gone),
// so it may navigate safely.
export function confirmDialog(title, text, confirmLabel, onConfirm) {
  var ref = null;
  var confirmed = false;
  var body = h('div', [
    h('h2.sheet-title', { text: title }),
    text ? h('p.sheet-text', { text: text }) : null,
    h('div.btn-row', [
      h('button.btn.secondary', { text: 'Cancel', attrs: { type: 'button' }, onclick: function () { ref.close(); } }),
      h('button.btn.danger', {
        text: confirmLabel,
        attrs: { type: 'button' },
        onclick: function () { confirmed = true; ref.close(); },
      }),
    ]),
  ]);
  ref = mount('dialog', body, { onClose: function () { if (confirmed) setTimeout(onConfirm, 0); } });
  return ref;
}

// A list of choices with radio marks. options: [{ value, label, hint }]
export function choiceSheet(title, options, value, onPick) {
  var ref = null;
  var list = h('div', options.map(function (o) {
    return h('button.option' + (o.value === value ? '.on' : ''), {
      attrs: { type: 'button', role: 'radio', 'aria-checked': o.value === value ? 'true' : 'false' },
      onclick: function () {
        onPick(o.value);
        ref.close();
      },
    }, [h('span', [o.label, o.hint ? h('span.ing-note', { text: o.hint }) : null]), h('span.radio')]);
  }));
  ref = openSheet(title, list);
  return ref;
}

// A sheet of actions. Each action runs after the sheet has closed.
// items: [{ label, run, danger }]
export function actionSheet(title, items) {
  var ref = null;
  var chosen = null;
  var list = h('div', items.map(function (it) {
    return h('button.option', {
      attrs: { type: 'button' },
      onclick: function () { chosen = it.run; ref.close(); },
    }, [h('span', { text: it.label, class: it.danger ? 'danger-text' : '' })]);
  }));
  ref = openSheet(title, list, { onClose: function () { if (chosen) setTimeout(chosen, 0); } });
  return ref;
}

export function toast(message) {
  var el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
}
