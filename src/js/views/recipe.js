// "Recipe with pantry check" artboard: servings stepper, ingredients with
// Enough / Low / Missing badges, add missing to shopping list, start cooking.
import { h, clear } from '../ui/dom.js';
import { navHead, stepper, section, statusBadge, setStatus, segmented, iconButton } from '../ui/components.js';
import { scaleIngredients, displayIngredient, duplicateRecipe } from '../lib/recipes.js';
import { checkRecipe, missingToShopping, expiringSoon, expiryText, findPantryItem } from '../lib/pantry.js';
import { mergeInto } from '../lib/shopping.js';
import { formatClock } from '../lib/timers.js';
import { recipeMeta } from './library.js';

function findRecipe(app, id) {
  for (var i = 0; i < app.state.recipes.length; i++) if (app.state.recipes[i].id === id) return app.state.recipes[i];
  return null;
}

export function recipeView(app, params) {
  var st = app.state;
  var recipe = findRecipe(app, params.id);
  if (!recipe) {
    return { el: h('div.view', [h('div.view-body', [navHead('Recipe', app.back), h('div.empty-state', { text: 'This recipe was deleted.' })])]) };
  }
  if (!params.servings) params.servings = recipe.servings;
  if (!params.units) params.units = st.settings.units;

  var ingHost = h('div.list-card');
  var actionHost = h('div');
  var expiryHost = h('div');

  function scaled() {
    return scaleIngredients(recipe.ingredients, recipe.servings, params.servings);
  }

  // Build rows once, then update amounts and badges in place, so the
  // badge colours cross-fade when the servings change.
  var rows = recipe.ingredients.map(function (ing, i) {
    var qty = h('span.qty');
    var badge = statusBadge('enough');
    var row = h('div.row.compact', [
      h('span.ing-name', [ing.name, ing.note ? h('span.ing-note', { text: ing.note }) : null]),
      h('span.row-end', [qty, badge]),
    ]);
    ingHost.appendChild(app.enter(row, 'ing' + i, i));
    return { qty: qty, badge: badge };
  });

  function update() {
    var list = scaled();
    var checks = checkRecipe(list, st.pantry);
    checks.forEach(function (c, i) {
      rows[i].qty.textContent = displayIngredient(c.ingredient, params.units).text;
      setStatus(rows[i].badge, c.status);
    });
    var missing = missingToShopping(checks);
    clear(actionHost);
    if (missing.length) {
      actionHost.appendChild(h('button.btn', {
        text: 'Add missing to shopping list',
        attrs: { type: 'button' },
        style: 'margin-top: 14px',
        onclick: function () {
          st.shopping = mergeInto(st.shopping, missing, recipe.name);
          app.persist('shopping');
          app.ui.toast('Added ' + missing.length + (missing.length === 1 ? ' item' : ' items') + ' to the shopping list');
        },
      }));
    } else if (recipe.ingredients.length) {
      actionHost.appendChild(h('p.hint', { text: 'Everything for this recipe is in your pantry.' }));
    }
    // Expiry warning for pantry items this recipe uses.
    clear(expiryHost);
    var used = [];
    recipe.ingredients.forEach(function (ing) {
      var item = findPantryItem(ing, st.pantry);
      if (item && used.indexOf(item) < 0) used.push(item);
    });
    var soon = expiringSoon(used, Date.now());
    if (soon.length) {
      expiryHost.appendChild(h('div.notice', {
        text: 'Use soon: ' + soon.map(function (x) { return x.item.name + ' (' + expiryText(x.days) + ')'; }).join(', '),
      }));
    }
  }

  function moreMenu() {
    app.ui.actions(recipe.name, [
      { label: 'Edit recipe', run: function () { app.push('edit', { id: recipe.id }); } },
      {
        label: 'Duplicate',
        run: function () {
          var copy = duplicateRecipe(recipe, Date.now());
          st.recipes.push(copy);
          app.persist('recipes');
          app.ui.toast('Duplicated as “' + copy.name + '”');
        },
      },
      {
        label: 'Add all to shopping list',
        run: function () {
          st.shopping = mergeInto(st.shopping, scaled(), recipe.name);
          app.persist('shopping');
          app.ui.toast('Added ' + recipe.ingredients.length + ' items to the shopping list');
        },
      },
      {
        label: 'Delete recipe',
        danger: true,
        run: function () {
          app.ui.confirm('Delete this recipe?', '“' + recipe.name + '” will be removed. This cannot be undone.', 'Delete', function () {
            st.recipes = st.recipes.filter(function (r) { return r.id !== recipe.id; });
            app.persist('recipes');
            app.ui.toast('Recipe deleted');
            app.back();
          });
        },
      },
    ]);
  }

  var steps = recipe.steps.length ? h('div.list-card', [
    h('ol.steps-list', recipe.steps.map(function (s, i) {
      return h('li.step-item', [
        h('span.step-num', { text: String(i + 1) }),
        h('div', [s.text, s.timerSeconds ? h('div.step-timer', { text: 'Timer ' + formatClock(s.timerSeconds * 1000) }) : null]),
      ]);
    })),
  ]) : null;

  var body = h('div.view-body', [
    navHead(shortName(recipe.name), app.back, iconButton('more', 'More actions', moreMenu)),
    h('h1.recipe-title', { text: recipe.name }),
    h('div.recipe-meta', { text: recipeMeta(recipe) }),
    stepper('Servings', params.servings, function (v) { params.servings = v; update(); }, 1, 99),
    expiryHost,
    recipe.ingredients.length ? section('Ingredients', segmented(
      [{ value: 'metric', label: 'Metric' }, { value: 'us', label: 'US' }],
      params.units,
      function (v) { params.units = v; update(); },
      'Units'
    )) : null,
    recipe.ingredients.length ? ingHost : null,
    actionHost,
    steps ? section('Steps') : null,
    steps,
  ]);

  update();

  var footer = h('div.view-footer', [
    h('button.btn.inverse', {
      text: 'Start cooking',
      attrs: { type: 'button' },
      disabled: !recipe.steps.length,
      onclick: function () { app.push('cook', { id: recipe.id, step: 0 }); },
    }),
  ]);

  return { el: h('div.view', [body, footer]) };
}

function shortName(name) {
  var words = name.split(' ');
  return words.length > 2 ? words.slice(0, 2).join(' ') : name;
}

