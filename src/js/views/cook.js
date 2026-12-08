// "Cook mode" artboard: dark screen, step counter with progress bar, large
// step text, timer ring, other running timers, Previous and Next.
import { h } from '../ui/dom.js';
import { iconButton, ring, idleRing } from '../ui/components.js';
import { sortTimers, nextToFinish, formatClock, STATUS } from '../lib/timers.js';
import { normalizeName } from '../lib/pantry.js';
import { motionReduced } from '../theme.js';

// "Roast the potatoes..." -> "Potatoes": name the timer after the first
// ingredient the step mentions.
function timerLabel(recipe, step, n) {
  var text = step.text.toLowerCase();
  for (var i = 0; i < recipe.ingredients.length; i++) {
    var name = recipe.ingredients[i].name;
    var first = normalizeName(name.split(' ')[0]);
    if (first.length > 2 && text.indexOf(first) >= 0) return name;
  }
  // Otherwise the first few words: "Heat the oven".
  var words = step.text.replace(/[.,;:!?()]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).join(' ');
  return words || 'Step ' + n;
}

export function cookView(app, params) {
  var st = app.state;
  var recipe = null;
  st.recipes.forEach(function (r) { if (r.id === params.id) recipe = r; });
  if (!recipe || !recipe.steps.length) {
    return { el: h('div.view.cook', [h('div.view-body', [iconButton('close', 'Close cook mode', app.back)])]) };
  }
  var n = recipe.steps.length;
  var idx = Math.max(0, Math.min(n - 1, params.step || 0));
  var step = recipe.steps[idx];
  var now = Date.now();

  function goStep(next) {
    if (next < 0 || next >= n) return;
    params.animDir = next > idx ? 'forward' : 'back';
    params.step = next;
    app.rerender();
  }

  var visible = sortTimers(st.timers, now);
  var mine = null;
  visible.forEach(function (t) {
    if (!mine && t.source && t.source.type === 'step' && t.source.recipeId === recipe.id && t.source.step === idx + 1) mine = t;
  });
  var others = visible.filter(function (t) { return t !== mine; });

  // Step text, sliding forward or back on Next / Previous.
  var stepEl = h('div.cook-step' + (step.text.length > 120 ? '.long' : ''), { text: step.text, attrs: { 'aria-live': 'polite' } });
  if (params.animDir && !motionReduced()) stepEl.classList.add(params.animDir === 'forward' ? 'enter-forward' : 'enter-back');
  params.animDir = null;

  var timerCard = null;
  if (mine) {
    var label = mine.status === STATUS.DONE ? mine.label + ' · Done, tap to dismiss'
      : mine.status === STATUS.PAUSED ? mine.label + ' · Paused, tap to resume'
        : mine.label + ' · Tap to pause';
    timerCard = h('button.cook-timer', {
      attrs: { type: 'button', 'aria-label': label },
      onclick: function () {
        if (mine.status === STATUS.DONE) app.timer.dismiss(mine.id);
        else app.timer.toggle(mine.id);
      },
    }, [ring(mine, now, 'big', true), h('div.cook-timer-label', { text: label })]);
  } else if (step.timerSeconds) {
    var name = timerLabel(recipe, step, idx + 1);
    timerCard = h('button.cook-timer', {
      attrs: { type: 'button', 'aria-label': 'Start a ' + formatClock(step.timerSeconds * 1000) + ' timer' },
      onclick: function () {
        app.startTimer({
          label: name,
          durationMs: step.timerSeconds * 1000,
          source: { type: 'step', recipeId: recipe.id, recipeName: recipe.name, step: idx + 1 },
        });
      },
    }, [idleRing(step.timerSeconds, 'big'), h('div.cook-timer-label', { text: name + ' · Tap to start' })]);
  }

  var rows = others.map(function (t) {
    var where = t.source && t.source.type === 'step' ? ' · Step ' + t.source.step : '';
    var cls = t.status === STATUS.DONE ? '.done' : t.status === STATUS.PAUSED ? '.paused' : '';
    return h('button.cook-row' + cls, {
      attrs: { type: 'button', 'aria-label': t.label + where + (t.status === STATUS.PAUSED ? ', paused' : '') },
      onclick: function () {
        if (t.status === STATUS.DONE) app.timer.dismiss(t.id);
        else app.timer.toggle(t.id);
      },
    }, [
      h('span', { text: t.label + where + (t.status === STATUS.PAUSED ? ' (paused)' : t.status === STATUS.DONE ? ' (done)' : '') }),
      h('span.t', { data: { clock: t.id } }),
    ]);
  });

  var next = nextToFinish(st.timers, now);
  var summary = next && visible.length > 1 ? h('div.cook-summary', [
    'Next to finish: ' + next.label + ' in ',
    h('span', { data: { clock: next.id } }),
  ]) : null;

  var body = h('div.view-body', [
    h('div.cook-top', [
      iconButton('close', 'Close cook mode', app.back),
      h('span.cook-count', { text: 'Step ' + (idx + 1) + ' of ' + n }),
      h('span.cook-name', { text: recipe.name }),
    ]),
    h('div.progress', { attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(idx + 1) } }, [
      h('div.progress-fill', { style: 'transform: scaleX(' + ((idx + 1) / n) + ')' }),
    ]),
    stepEl,
    timerCard,
    summary,
    rows,
    h('button.cook-link', { text: 'All timers ›', attrs: { type: 'button' }, onclick: function () { app.push('timers', { pushed: true }); } }),
  ]);

  var footer = h('div.view-footer', [
    h('button.cook-btn', { text: 'Previous', attrs: { type: 'button' }, disabled: idx === 0, onclick: function () { goStep(idx - 1); } }),
    h('button.cook-btn.primary', {
      text: idx === n - 1 ? 'Finish' : 'Next step',
      attrs: { type: 'button' },
      onclick: function () { if (idx === n - 1) app.back(); else goStep(idx + 1); },
    }),
  ]);

  return {
    el: h('div.view.cook', [body, footer]),
    onEnter: function () { app.keepAwake(true); },
    onLeave: function () { app.keepAwake(false); },
  };
}
