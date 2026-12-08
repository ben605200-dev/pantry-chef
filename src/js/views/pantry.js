// "Pantry" artboard: expiring-soon warning, grouped items, quick subtract.
import { h } from '../ui/dom.js';
import { iconButton, section } from '../ui/components.js';
import { UNITS, normalizeUnit } from '../lib/units.js';
import { formatQuantity, parseAmount, formatAmount } from '../lib/recipes.js';
import { expiringSoon, expiryText, subtract, makePantryItem, checkRecipe, STATUS } from '../lib/pantry.js';

var DEFAULT_GROUPS = ['Fridge and dry goods', 'Spices and staples'];

// Pantry items that some saved recipe needs more of than you have.
function lowItemIds(recipes, pantry) {
  var low = {};
  recipes.forEach(function (r) {
    checkRecipe(r.ingredients, pantry).forEach(function (c) {
      if (c.status === STATUS.LOW && c.item && !c.unitMismatch) low[c.item.id] = true;
    });
  });
  return low;
}

function groupsOf(pantry) {
  var groups = DEFAULT_GROUPS.slice();
  pantry.forEach(function (p) { if (p.group && groups.indexOf(p.group) < 0) groups.push(p.group); });
  return groups;
}

function itemSheet(app, item) {
  var st = app.state;
  var ref = null;
  var isNew = !item;
  var d = item ? Object.assign({}, item) : makePantryItem({ name: '', amount: 1, unit: 'pc' });
  var err = h('div.field-error', { attrs: { role: 'alert' } });
  var name = h('input.input', { attrs: { placeholder: 'Lemons', 'aria-label': 'Item name', autocapitalize: 'sentences' }, value: d.name });
  var amount = h('input.input', { attrs: { inputmode: 'decimal', 'aria-label': 'Amount' }, value: formatAmount(d.amount, d.unit) });
  var unit = h('select.input', { attrs: { 'aria-label': 'Unit' } }, UNITS.map(function (u) {
    var o = h('option', { text: u.id === 'pc' ? 'pcs' : u.label, attrs: { value: u.id } });
    if (u.id === normalizeUnit(d.unit)) o.selected = true;
    return o;
  }));
  var expiry = h('input.input', { attrs: { type: 'date', 'aria-label': 'Expiry date (optional)' }, value: d.expiry || '' });
  var groupList = h('datalist#pc-groups', groupsOf(st.pantry).map(function (g) { return h('option', { attrs: { value: g } }); }));
  var group = h('input.input', { attrs: { list: 'pc-groups', 'aria-label': 'Group' }, value: d.group || DEFAULT_GROUPS[0] });

  function saveItem() {
    var n = name.value.trim();
    var a = parseAmount(amount.value);
    if (!n) { err.textContent = 'Give the item a name.'; return; }
    if (a == null || a < 0) { err.textContent = 'Enter an amount, like 2, 0.5 or 1 1/2.'; return; }
    var next = makePantryItem({ id: d.id, name: n, amount: a, unit: unit.value, expiry: expiry.value || null, group: group.value.trim() || DEFAULT_GROUPS[0] });
    if (isNew) st.pantry.push(next);
    else st.pantry = st.pantry.map(function (p) { return p.id === next.id ? next : p; });
    ref.close();
    app.commit('pantry');
  }

  var children = [
    h('label.field', [h('span.field-label', { text: 'Name' }), name]),
    h('div.field-row', [
      h('label.field', [h('span.field-label', { text: 'Amount' }), amount]),
      h('label.field', [h('span.field-label', { text: 'Unit' }), unit]),
    ]),
    h('label.field', [h('span.field-label', { text: 'Expiry date (optional)' }), expiry]),
    h('label.field', [h('span.field-label', { text: 'Group' }), group, groupList]),
    err,
    h('button.btn.tall', { text: isNew ? 'Add to pantry' : 'Save', attrs: { type: 'button' }, onclick: saveItem }),
  ];
  if (!isNew) {
    children.push(h('button.btn.danger', {
      text: 'Remove from pantry',
      attrs: { type: 'button' },
      onclick: function () {
        ref.close();
        app.ui.confirm('Remove ' + d.name + '?', 'It will be taken out of your pantry.', 'Remove', function () {
          st.pantry = st.pantry.filter(function (p) { return p.id !== d.id; });
          app.commit('pantry');
        });
      },
    }));
  }
  ref = app.ui.openSheet(isNew ? 'Add pantry item' : 'Edit pantry item', h('div', children), { autofocus: isNew });
}

export function pantryView(app) {
  var st = app.state;
  var now = Date.now();
  var low = lowItemIds(st.recipes, st.pantry);
  var soon = expiringSoon(st.pantry, now);

  var head = h('div.page-head', [
    h('h1.page-title', { text: 'Pantry' }),
    iconButton('+', 'Add pantry item', function () { itemSheet(app, null); }, true),
  ]);

  var warning = soon.length ? h('div.notice', {
    attrs: { role: 'status' },
    text: 'Expiring soon: ' + soon.map(function (x) { return x.item.name + ' (' + expiryText(x.days) + ')'; }).join(', '),
  }) : null;

  function row(item, i) {
    var value;
    if (!(item.amount > 0)) value = h('span.row-value.empty', { text: 'Empty' });
    else if (low[item.id]) value = h('span.row-value.low.qty', { text: formatQuantity(item.amount, item.unit) + ' · low' });
    else value = h('span.row-value.qty', { text: formatQuantity(item.amount, item.unit) });
    var el = h('div.row', [
      h('button.row-main', {
        attrs: { type: 'button', 'aria-label': 'Edit ' + item.name },
        style: 'border: 0; background: none; padding: 0; text-align: left; min-height: 48px',
        onclick: function () { itemSheet(app, item); },
      }, [h('div', { text: item.name })]),
      h('span.row-end', [
        value,
        h('button.mini-btn', {
          attrs: { type: 'button', 'aria-label': 'Use some ' + item.name },
          disabled: !(item.amount > 0),
          onclick: function () {
            st.pantry = st.pantry.map(function (p) { return p.id === item.id ? subtract(p) : p; });
            app.commit('pantry');
          },
        }, [h('span', { text: '−' })]),
      ]),
    ]);
    return app.enter(el, item.id, i);
  }

  var groups = groupsOf(st.pantry);
  var sections = [];
  groups.forEach(function (g) {
    var items = st.pantry.filter(function (p) { return (p.group || DEFAULT_GROUPS[0]) === g; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
    if (!items.length) return;
    sections.push(section(g));
    sections.push(h('div.list-card', items.map(row)));
  });

  var empty = st.pantry.length ? null : h('div.empty-state', [
    h('strong', { text: 'Your pantry is empty' }),
    'Add what you have at home. Recipes then show what is Enough, Low or Missing.',
    h('button.btn', { text: 'Add pantry item', attrs: { type: 'button' }, onclick: function () { itemSheet(app, null); } }),
  ]);

  return { el: h('div.view', [h('div.view-body', [head, warning, sections, empty])]) };
}
