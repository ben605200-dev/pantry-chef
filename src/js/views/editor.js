// Add or edit a recipe. Not in the mockups: built from the same parts.
import { h, clear } from '../ui/dom.js';
import { navHead, section } from '../ui/components.js';
import { UNITS, normalizeUnit } from '../lib/units.js';
import { makeRecipe, parseAmount, formatAmount, allTags } from '../lib/recipes.js';
import { findPantryItem } from '../lib/pantry.js';

var keyCounter = 0;
// Stable key per draft row, so only new rows animate in.
function rowKey(row) {
  if (!row._k) {
    keyCounter++;
    Object.defineProperty(row, '_k', { value: 'row' + keyCounter, enumerable: false });
  }
  return row._k;
}

function unitSelect(value, onChange) {
  var sel = h('select.input.unit', { attrs: { 'aria-label': 'Unit' }, onchange: function (e) { onChange(e.target.value); } });
  UNITS.forEach(function (u) {
    var opt = h('option', { text: u.id === 'pc' ? 'pcs' : u.label, attrs: { value: u.id } });
    if (u.id === normalizeUnit(value)) opt.selected = true;
    sel.appendChild(opt);
  });
  return sel;
}

function draftFrom(recipe, defaultServings) {
  if (!recipe) {
    return {
      name: '', servings: String(defaultServings || 4), prep: '', cook: '', tags: '',
      ingredients: [{ amount: '', unit: 'g', name: '', note: '' }],
      steps: [{ text: '', minutes: '' }],
    };
  }
  return {
    name: recipe.name,
    servings: String(recipe.servings),
    prep: recipe.prepMinutes ? String(recipe.prepMinutes) : '',
    cook: recipe.cookMinutes ? String(recipe.cookMinutes) : '',
    tags: (recipe.tags || []).join(', '),
    ingredients: recipe.ingredients.map(function (i) {
      return { amount: i.amount == null ? '' : formatAmount(i.amount, i.unit), unit: i.unit, name: i.name, note: i.note || '', pantryItemId: i.pantryItemId };
    }),
    steps: recipe.steps.map(function (s) {
      return { text: s.text, minutes: s.timerSeconds ? String(Math.round((s.timerSeconds / 60) * 100) / 100) : '' };
    }),
  };
}

export function editorView(app, params) {
  var st = app.state;
  var existing = null;
  st.recipes.forEach(function (r) { if (r.id === params.id) existing = r; });
  if (!params.draft) params.draft = draftFrom(existing, st.settings.defaultServings);
  var d = params.draft;
  var errorEl = h('div.field-error', { attrs: { role: 'alert' } });

  function input(value, attrs, onInput) {
    return h('input.input', { attrs: attrs, value: value, oninput: function (e) { onInput(e.target.value); } });
  }

  function field(label, control) {
    return h('label.field', [h('span.field-label', { text: label }), control]);
  }

  var ingHost = h('div');
  function renderIngredients() {
    clear(ingHost);
    d.ingredients.forEach(function (ing, i) {
      var box = h('div.ing-edit', [
        h('div.line', [
          input(ing.amount, { inputmode: 'decimal', placeholder: 'Qty', 'aria-label': 'Amount' }, function (v) { ing.amount = v; }),
          unitSelect(ing.unit, function (v) { ing.unit = v; }),
          input(ing.name, { placeholder: 'Ingredient', 'aria-label': 'Ingredient name' }, function (v) { ing.name = v; }),
        ]),
        h('div.line', [
          input(ing.note, { placeholder: 'Note (optional)', 'aria-label': 'Note' }, function (v) { ing.note = v; }),
          h('button.remove-btn', {
            text: '×',
            attrs: { type: 'button', 'aria-label': 'Remove ingredient' },
            onclick: function () { app.leave(box, function () { d.ingredients.splice(i, 1); renderIngredients(); }); },
          }),
        ]),
      ]);
      var line = box.firstChild.children;
      line[0].classList.add('amt');
      line[2].classList.add('name');
      box.lastChild.firstChild.classList.add('note');
      ingHost.appendChild(app.enter(box, rowKey(ing), 0));
    });
  }

  var stepHost = h('div');
  function renderSteps() {
    clear(stepHost);
    d.steps.forEach(function (s, i) {
      var box = h('div.step-edit', [
        h('div.line', [
          h('textarea.input', {
            attrs: { placeholder: 'Step ' + (i + 1), 'aria-label': 'Step ' + (i + 1), rows: '3' },
            value: s.text,
            oninput: function (e) { s.text = e.target.value; },
          }),
        ]),
        h('div.line', [
          input(s.minutes, { inputmode: 'decimal', placeholder: 'Timer', 'aria-label': 'Timer minutes for step ' + (i + 1) }, function (v) { s.minutes = v; }),
          h('span.tlabel', { text: 'minutes (optional timer)' }),
          h('button.remove-btn', {
            text: '×',
            attrs: { type: 'button', 'aria-label': 'Remove step ' + (i + 1) },
            onclick: function () { app.leave(box, function () { d.steps.splice(i, 1); renderSteps(); }); },
          }),
        ]),
      ]);
      box.lastChild.firstChild.classList.add('tmin');
      stepHost.appendChild(app.enter(box, rowKey(s), 0));
    });
  }

  var tagInput = input(d.tags, { placeholder: 'Dinner, Quick', 'aria-label': 'Tags, separated by commas' }, function (v) { d.tags = v; });
  var known = allTags(st.recipes);
  var tagChips = known.length ? h('div.chips', known.map(function (t) {
    return h('button.chip', {
      attrs: { type: 'button' },
      onclick: function () {
        var list = d.tags.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        if (list.indexOf(t) < 0) list.push(t);
        d.tags = list.join(', ');
        tagInput.value = d.tags;
      },
    }, [h('span', { text: '+ ' + t })]);
  })) : null;

  function save() {
    var name = d.name.trim();
    if (!name) {
      errorEl.textContent = 'Give the recipe a name.';
      return;
    }
    var bad = d.ingredients.filter(function (i) { return i.name.trim() && i.amount.trim() && parseAmount(i.amount) == null; });
    if (bad.length) {
      errorEl.textContent = 'Check the amount for “' + bad[0].name + '”. Use numbers like 2, 0.5 or 1 1/2.';
      return;
    }
    var ingredients = d.ingredients.filter(function (i) { return i.name.trim(); }).map(function (i) {
      var ing = { name: i.name.trim(), amount: parseAmount(i.amount), unit: i.unit, note: i.note.trim() };
      var item = findPantryItem({ name: ing.name }, st.pantry);
      if (item) ing.pantryItemId = item.id;
      return ing;
    });
    var steps = d.steps.filter(function (s) { return s.text.trim(); }).map(function (s) {
      var m = parseAmount(s.minutes);
      return { text: s.text.trim(), timerSeconds: m > 0 ? Math.round(m * 60) : 0 };
    });
    var recipe = makeRecipe({
      id: existing ? existing.id : null,
      createdAt: existing ? existing.createdAt : null,
      name: name,
      servings: Math.max(1, Math.round(parseAmount(d.servings) || 1)),
      prepMinutes: Math.max(0, Math.round(parseAmount(d.prep) || 0)),
      cookMinutes: Math.max(0, Math.round(parseAmount(d.cook) || 0)),
      tags: d.tags.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
      ingredients: ingredients,
      steps: steps,
    }, Date.now());
    if (existing) {
      st.recipes = st.recipes.map(function (r) { return r.id === recipe.id ? recipe : r; });
      app.persist('recipes');
      app.ui.toast('Recipe saved');
      app.back();
    } else {
      st.recipes.push(recipe);
      app.persist('recipes');
      app.ui.toast('Recipe added');
      app.replace('recipe', { id: recipe.id });
    }
  }

  renderIngredients();
  renderSteps();

  var body = h('div.view-body', [
    navHead(existing ? 'Edit recipe' : 'New recipe', app.back, null, true),
    h('div', { style: 'height: 16px' }),
    field('Name', input(d.name, { placeholder: 'Lemon chicken with potatoes', autocapitalize: 'sentences' }, function (v) { d.name = v; })),
    h('div.field-row', [
      field('Servings', input(d.servings, { inputmode: 'numeric' }, function (v) { d.servings = v; })),
      field('Prep min', input(d.prep, { inputmode: 'numeric' }, function (v) { d.prep = v; })),
      field('Cook min', input(d.cook, { inputmode: 'numeric' }, function (v) { d.cook = v; })),
    ]),
    field('Tags', tagInput),
    tagChips,
    section('Ingredients'),
    ingHost,
    h('button.btn.secondary', {
      text: '+ Add ingredient',
      attrs: { type: 'button' },
      onclick: function () { d.ingredients.push({ amount: '', unit: 'g', name: '', note: '' }); renderIngredients(); },
    }),
    section('Steps'),
    stepHost,
    h('button.btn.secondary', {
      text: '+ Add step',
      attrs: { type: 'button' },
      onclick: function () { d.steps.push({ text: '', minutes: '' }); renderSteps(); },
    }),
  ]);

  var footer = h('div.view-footer', [errorEl, h('button.btn.tall', { text: existing ? 'Save recipe' : 'Add recipe', attrs: { type: 'button' }, onclick: save })]);
  return { el: h('div.view', [body, footer]) };
}
