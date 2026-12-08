// Shopping list. Not in the mockups: designed in the style of the Pantry
// screen. Tap to tick, long-press to remove, clear checked.
import { h } from '../ui/dom.js';
import { iconButton, section, checkMark } from '../ui/components.js';
import { UNITS } from '../lib/units.js';
import { formatQuantity, parseAmount } from '../lib/recipes.js';
import { mergeInto, buildFromRecipes, toggleChecked, removeItem, clearChecked } from '../lib/shopping.js';

var LONG_PRESS_MS = 550;

function addSheet(app) {
  var st = app.state;
  var ref = null;
  var picks = {};
  var recipes = st.recipes.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });

  var recipeRows = recipes.map(function (r) {
    var servings = r.servings;
    var count = h('span.stepper-value', { text: String(servings) });
    var rowEl = h('div.row', [
      h('button.row-main', {
        attrs: { type: 'button', role: 'checkbox', 'aria-checked': 'false' },
        style: 'display: flex; flex-direction: row; align-items: center; border: 0; background: none; padding: 0; text-align: left; min-height: 48px',
        onclick: function (e) {
          var on = !picks[r.id];
          if (on) picks[r.id] = { recipe: r, servings: servings };
          else delete picks[r.id];
          rowEl.classList.toggle('checked', on);
          e.currentTarget.setAttribute('aria-checked', on ? 'true' : 'false');
        },
      }, [checkMark(), h('span', { text: r.name })]),
      h('span.stepper-ctrl', [
        h('button.step-btn', { attrs: { type: 'button', 'aria-label': 'Fewer servings of ' + r.name }, onclick: function () { servings = Math.max(1, servings - 1); count.textContent = servings; if (picks[r.id]) picks[r.id].servings = servings; } }, [h('span', { text: '−' })]),
        count,
        h('button.step-btn', { attrs: { type: 'button', 'aria-label': 'More servings of ' + r.name }, onclick: function () { servings = Math.min(99, servings + 1); count.textContent = servings; if (picks[r.id]) picks[r.id].servings = servings; } }, [h('span', { text: '+' })]),
      ]),
    ]);
    return rowEl;
  });

  var name = h('input.input', { attrs: { placeholder: 'Bread', 'aria-label': 'Item name' } });
  var amount = h('input.input', { attrs: { inputmode: 'decimal', placeholder: '1', 'aria-label': 'Amount' } });
  var unit = h('select.input', { attrs: { 'aria-label': 'Unit' } }, UNITS.map(function (u) {
    return h('option', { text: u.id === 'pc' ? 'pcs' : u.label, attrs: { value: u.id }, selected: u.id === 'pc' });
  }));

  ref = app.ui.openSheet('Add to shopping list', h('div', [
    recipes.length ? h('div.field-label', { text: 'From recipes (servings on the right)' }) : null,
    recipes.length ? h('div.list-card', recipeRows) : null,
    recipes.length ? h('button.btn', {
      text: 'Add selected recipes',
      attrs: { type: 'button' },
      style: 'margin-top: 12px',
      onclick: function () {
        var sel = Object.keys(picks).map(function (k) { return picks[k]; });
        if (!sel.length) { app.ui.toast('Pick at least one recipe'); return; }
        st.shopping = buildFromRecipes(sel, st.shopping);
        ref.close();
        app.commit('shopping');
      },
    }) : null,
    h('div.field-label', { text: 'Or add one item', style: 'margin-top: 22px' }),
    h('div.field-row', [
      h('label.field', { style: 'flex: 2' }, [name]),
      h('label.field', [amount]),
      h('label.field', [unit]),
    ]),
    h('button.btn.secondary', {
      text: 'Add item',
      attrs: { type: 'button' },
      onclick: function () {
        if (!name.value.trim()) { name.focus(); return; }
        var a = parseAmount(amount.value);
        st.shopping = mergeInto(st.shopping, [{ name: name.value, amount: a, unit: unit.value }]);
        ref.close();
        app.commit('shopping');
      },
    }),
  ]));
}

export function shoppingView(app) {
  var st = app.state;

  function row(item, i) {
    var pressTimer = null;
    var longPressed = false;
    var el = h('button.row.shop-row' + (item.checked ? '.checked' : ''), {
      attrs: { type: 'button', role: 'checkbox', 'aria-checked': item.checked ? 'true' : 'false' },
    }, [
      checkMark(),
      h('span.row-main', [
        h('span.shop-name', { text: item.name }),
        item.needsConversion ? h('span.badge.warn', { text: 'Check units', style: 'margin: 0 0 0 8px; vertical-align: middle' }) : null,
        item.sources && item.sources.length ? h('div.sub', { text: item.sources.join(', ') }) : null,
      ]),
      h('span.qty', { text: item.amount == null ? '' : formatQuantity(item.amount, item.unit) }),
    ]);
    function cancelPress() { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } }
    function startPress() {
      longPressed = false;
      cancelPress();
      pressTimer = setTimeout(function () {
        longPressed = true;
        if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { /* ignore */ } }
        app.leave(el, function () {
          st.shopping = removeItem(st.shopping, item.id);
          app.commit('shopping');
          app.ui.toast('Removed ' + item.name);
        });
      }, LONG_PRESS_MS);
    }
    el.addEventListener('touchstart', startPress, { passive: true });
    el.addEventListener('mousedown', startPress);
    ['touchend', 'touchmove', 'touchcancel', 'mouseup', 'mouseleave'].forEach(function (ev) { el.addEventListener(ev, cancelPress); });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.addEventListener('click', function () {
      if (longPressed) return;
      var on = !el.classList.contains('checked');
      el.classList.toggle('checked', on);
      el.setAttribute('aria-checked', on ? 'true' : 'false');
      st.shopping = toggleChecked(st.shopping, item.id);
      app.persist('shopping');
      // Let the tick animation play, then move the item to its section.
      setTimeout(app.rerender, 350);
    });
    return app.enter(el, item.id, i);
  }

  var toBuy = st.shopping.filter(function (i) { return !i.checked; });
  var inBasket = st.shopping.filter(function (i) { return i.checked; });
  var needsConv = st.shopping.some(function (i) { return i.needsConversion; });

  var head = h('div.page-head', [
    h('h1.page-title', { text: 'Shopping' }),
    iconButton('+', 'Add to shopping list', function () { addSheet(app); }, true),
  ]);

  var body = h('div.view-body', [
    head,
    needsConv ? h('div.notice', { text: 'Some items are listed in more than one unit. Check them before you shop.' }) : null,
    toBuy.length ? section('To buy') : null,
    toBuy.length ? h('div.list-card', toBuy.map(row)) : null,
    inBasket.length ? section('In the basket') : null,
    inBasket.length ? h('div.list-card', inBasket.map(row)) : null,
    inBasket.length ? h('button.btn.secondary', {
      text: 'Clear checked items',
      attrs: { type: 'button' },
      style: 'margin-top: 14px',
      onclick: function () {
        var rows = body.querySelectorAll('.shop-row.checked');
        var done = 0;
        var finish = function () {
          done++;
          if (done === rows.length) {
            st.shopping = clearChecked(st.shopping);
            app.commit('shopping');
          }
        };
        Array.prototype.forEach.call(rows, function (r) { app.leave(r, finish); });
      },
    }) : null,
    st.shopping.length ? h('p.hint', { text: 'Tap to tick off. Long-press to remove.' }) : h('div.empty-state', [
      h('strong', { text: 'Your shopping list is empty' }),
      'Add what is missing from a recipe, or build a list from several recipes at once.',
      h('button.btn', { text: 'Add from recipes', attrs: { type: 'button' }, onclick: function () { addSheet(app); } }),
    ]),
  ]);

  return { el: h('div.view', [body]) };
}
