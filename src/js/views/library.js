// "Recipe library" artboard: search, tag chips, recipe cards with a pantry
// status badge.
import { h, clear } from '../ui/dom.js';
import { iconButton } from '../ui/components.js';
import { filterRecipes, allTags } from '../lib/recipes.js';
import { checkRecipe, pantrySummary } from '../lib/pantry.js';

export function recipeMeta(r) {
  var parts = [r.servings + (r.servings === 1 ? ' serving' : ' servings')];
  if (r.prepMinutes) parts.push(r.prepMinutes + ' min prep');
  if (r.cookMinutes) parts.push(r.cookMinutes + ' min cook');
  return parts.join(' · ');
}

function plural(n, word) {
  return n + ' ' + word + (n === 1 ? '' : 's');
}

export function pantryBadge(recipe, pantry) {
  if (!recipe.ingredients || !recipe.ingredients.length) return null;
  var s = pantrySummary(checkRecipe(recipe.ingredients, pantry));
  if (s.ready) return h('span.badge.ok', { text: 'Pantry ready' });
  if (s.missing) return h('span.badge.warn', { text: plural(s.missing, 'item') + ' missing' });
  return h('span.badge.warn', { text: plural(s.low, 'item') + ' low' });
}

export function libraryView(app, params) {
  var st = app.state;
  if (!params.tag) params.tag = 'All';
  var listHost = h('div.recipe-list');
  var chipsHost = h('div.chips', { attrs: { role: 'group', 'aria-label': 'Filter by tag' } });

  function renderChips() {
    clear(chipsHost);
    ['All'].concat(allTags(st.recipes)).forEach(function (tag) {
      var on = params.tag === tag;
      chipsHost.appendChild(h('button.chip' + (on ? '.on' : ''), {
        attrs: { type: 'button', 'aria-pressed': on ? 'true' : 'false' },
        onclick: function () { params.tag = tag; renderChips(); renderList(); },
      }, [h('span', { text: tag })]));
    });
  }

  function renderList() {
    clear(listHost);
    // Most recently changed first.
    var sorted = st.recipes.slice().sort(function (a, b) { return String(b.updatedAt).localeCompare(String(a.updatedAt)); });
    var list = filterRecipes(sorted, params.query, params.tag);
    if (!st.recipes.length) {
      listHost.appendChild(h('div.empty-state', [
        h('strong', { text: 'No recipes yet' }),
        'Add your first recipe to scale it, check it against your pantry and cook it step by step.',
        h('button.btn', { text: 'Add recipe', attrs: { type: 'button' }, onclick: function () { app.push('edit', {}); } }),
      ]));
      return;
    }
    if (!list.length) {
      listHost.appendChild(h('div.empty-state', { text: 'No recipes match.' }));
      return;
    }
    list.forEach(function (r, i) {
      var badges = h('div.badges', (r.tags || []).map(function (t) { return h('span.badge.tag', { text: t }); }));
      var pb = pantryBadge(r, st.pantry);
      if (pb) badges.appendChild(pb);
      var card = h('button.card', {
        attrs: { type: 'button' },
        onclick: function () { app.push('recipe', { id: r.id }); },
      }, [
        h('div.recipe-name', { text: r.name }),
        h('div.recipe-meta', { text: recipeMeta(r) }),
        badges.children.length ? badges : null,
      ]);
      listHost.appendChild(app.enter(card, r.id, i));
    });
  }

  var head = h('div.page-head', [
    h('h1.page-title', { text: 'Recipes' }),
    h('div.head-actions', [
      iconButton('gear', 'Settings', function () { app.push('settings', {}); }),
      iconButton('+', 'Add recipe', function () { app.push('edit', {}); }, true),
    ]),
  ]);

  var search = h('input.search', {
    attrs: { type: 'search', placeholder: 'Search recipes', 'aria-label': 'Search recipes', autocomplete: 'off' },
    value: params.query || '',
    oninput: function (e) { params.query = e.target.value; renderList(); },
  });

  renderChips();
  renderList();
  return { el: h('div.view', [h('div.view-body', [head, search, chipsHost, listHost])]) };
}
