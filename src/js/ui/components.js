// Reusable pieces of UI.
import { h, icon } from './dom.js';
import { ringAngles, progress, remaining, formatClock, STATUS } from '../lib/timers.js';

// Circular countdown ring. Updated each second by updateLive().
export function ring(timer, now, size, showLabel) {
  var el = h('div.ring' + (size ? '.' + size : ''), {
    data: { tid: timer.id },
    attrs: { role: 'img', 'aria-label': 'Time left' },
  });
  if (timer.color) el.style.setProperty('--ring-color', timer.color);
  var right = h('div.ring-arc');
  var left = h('div.ring-arc');
  el.appendChild(h('div.ring-track'));
  el.appendChild(h('div.ring-half.r', [right]));
  el.appendChild(h('div.ring-half.l', [left]));
  if (showLabel) el.appendChild(h('div.ring-label', { data: { clock: timer.id } }));
  el._arcs = { right: right, left: left };
  setRing(el, timer, now, true);
  return el;
}

// A ring for a step timer that has not started yet: full, showing duration.
export function idleRing(seconds, size) {
  var el = ring({ id: 'idle', durationMs: seconds * 1000, status: 'paused', remainingMs: seconds * 1000 }, 0, size, true);
  el.removeAttribute('data-tid');
  el.querySelector('.ring-label').removeAttribute('data-clock');
  el.querySelector('.ring-label').textContent = formatClock(seconds * 1000);
  el.classList.remove('paused');
  return el;
}

export function setRing(el, timer, now, instant) {
  // A finished timer shows a full ring that pulses.
  var a = ringAngles(timer.status === STATUS.DONE ? 1 : progress(timer, now));
  var key = Math.round(a.right) + ',' + Math.round(a.left);
  if (el._key === key && !instant) return;
  el._key = key;
  if (instant) el.classList.add('instant');
  el._arcs.right.style.transform = 'rotate(' + a.right + 'deg)';
  el._arcs.left.style.transform = 'rotate(' + a.left + 'deg)';
  el.classList.toggle('done', timer.status === STATUS.DONE);
  el.classList.toggle('paused', timer.status === STATUS.PAUSED);
  if (instant) {
    // Re-enable the smooth 1s transition after this frame.
    void el.offsetWidth;
    setTimeout(function () { el.classList.remove('instant'); }, 30);
  }
}

// Update every live clock and ring inside root.
export function updateLive(root, timersById, now) {
  var clocks = root.querySelectorAll('[data-clock]');
  for (var i = 0; i < clocks.length; i++) {
    var t = timersById[clocks[i].getAttribute('data-clock')];
    if (!t) continue;
    var text = t.status === STATUS.DONE ? '00:00' : formatClock(remaining(t, now));
    if (clocks[i].textContent !== text) clocks[i].textContent = text;
  }
  var rings = root.querySelectorAll('.ring[data-tid]');
  for (var j = 0; j < rings.length; j++) {
    var rt = timersById[rings[j].getAttribute('data-tid')];
    if (rt && rings[j]._arcs) setRing(rings[j], rt, now, false);
  }
}

// Enough / Low / Missing badge whose colours cross-fade (opacity only).
export function statusBadge(status) {
  return h('span.status', { data: { s: status }, attrs: { role: 'status' } }, [
    h('span.s-enough', { text: 'Enough' }),
    h('span.s-low', { text: 'Low' }),
    h('span.s-missing', { text: 'Missing' }),
  ]);
}

export function setStatus(el, status) {
  el.setAttribute('data-s', status);
}

export function toggle(on, label, onChange) {
  var el = h('button.switch', {
    attrs: { type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label },
    onclick: function () {
      var next = el.getAttribute('aria-checked') !== 'true';
      el.setAttribute('aria-checked', next ? 'true' : 'false');
      onChange(next);
    },
  }, [h('span.track'), h('span.knob')]);
  return el;
}

export function iconButton(content, label, onClick, accent) {
  var dot = h('span.dot', [typeof content === 'string' && content.length > 2 ? icon(content) : content]);
  return h('button.icon-btn' + (accent ? '.accent' : ''), {
    attrs: { type: 'button', 'aria-label': label },
    onclick: onClick,
  }, [dot]);
}

export function backButton(onClick) {
  return iconButton('‹', 'Back', onClick);
}

export function navHead(title, onBack, right, large) {
  return h('div.nav-head', [
    backButton(onBack),
    h('div.nav-title' + (large ? '.large' : ''), { text: title, attrs: { role: 'heading', 'aria-level': '1' } }),
    right || h('div.nav-spacer'),
  ]);
}

export function stepper(label, value, onChange, min, max) {
  var valueEl = h('span.stepper-value', { text: String(value), attrs: { 'aria-live': 'polite' } });
  var current = value;
  function set(v) {
    var next = Math.max(min || 1, Math.min(max || 99, v));
    if (next === current) return;
    current = next;
    valueEl.textContent = String(next);
    onChange(next);
  }
  return h('div.stepper', [
    h('span', { text: label }),
    h('span.stepper-ctrl', [
      h('button.step-btn', { attrs: { type: 'button', 'aria-label': 'Fewer ' + label.toLowerCase() }, onclick: function () { set(current - 1); } }, [h('span', { text: '−' })]),
      valueEl,
      h('button.step-btn.plus', { attrs: { type: 'button', 'aria-label': 'More ' + label.toLowerCase() }, onclick: function () { set(current + 1); } }, [h('span', { text: '+' })]),
    ]),
  ]);
}

export function section(title, right) {
  return h('div.section', [h('span', { text: title }), right || null]);
}

export function segmented(options, value, onChange, label) {
  var el = h('div.segmented', { attrs: { role: 'radiogroup', 'aria-label': label } });
  options.forEach(function (o) {
    var b = h('button' + (o.value === value ? '.on' : ''), {
      text: o.label,
      attrs: { type: 'button', role: 'radio', 'aria-checked': o.value === value ? 'true' : 'false' },
      onclick: function () {
        Array.prototype.forEach.call(el.children, function (c) {
          c.classList.remove('on');
          c.setAttribute('aria-checked', 'false');
        });
        b.classList.add('on');
        b.setAttribute('aria-checked', 'true');
        onChange(o.value);
      },
    });
    el.appendChild(b);
  });
  return el;
}

export function checkMark() {
  var c = h('span.check', { attrs: { 'aria-hidden': 'true' } });
  c.appendChild(icon('check', 16));
  return c;
}
