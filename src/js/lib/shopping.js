// Shopping list: building from recipes and merging identical ingredients.
import { normalizeUnit, compatible } from './units.js';
import { normalizeName } from './pantry.js';
import { scaleIngredients, newId } from './recipes.js';

function keyOf(name, unit) {
  return normalizeName(name) + '|' + normalizeUnit(unit);
}

// Re-flag entries: an item needs unit conversion when the list holds the
// same ingredient under another unit (e.g. 200 g flour and 1 cup flour).
function flagConversions(list) {
  var unitsByName = {};
  list.forEach(function (it) {
    var n = normalizeName(it.name);
    if (!unitsByName[n]) unitsByName[n] = [];
    if (unitsByName[n].indexOf(normalizeUnit(it.unit)) < 0) unitsByName[n].push(normalizeUnit(it.unit));
  });
  return list.map(function (it) {
    var units = unitsByName[normalizeName(it.name)];
    var needs = units.length > 1;
    var convertible = needs && units.every(function (u) { return compatible(u, it.unit); });
    return Object.assign({}, it, { needsConversion: needs, convertible: convertible });
  });
}

// Merge new entries into an existing list. Same name and same unit add up;
// different units stay separate and are flagged. Ticked items that get more
// added become unticked again.
export function mergeInto(list, entries, source) {
  var out = (list || []).map(function (it) { return Object.assign({}, it); });
  var index = {};
  out.forEach(function (it, i) { index[keyOf(it.name, it.unit)] = i; });
  (entries || []).forEach(function (e) {
    if (!e || !String(e.name || '').trim()) return;
    var k = keyOf(e.name, e.unit);
    var amount = typeof e.amount === 'number' && !isNaN(e.amount) ? e.amount : null;
    if (index[k] !== undefined) {
      var it = out[index[k]];
      if (amount !== null) it.amount = (typeof it.amount === 'number' ? it.amount : 0) + amount;
      if (source && (it.sources || []).indexOf(source) < 0) it.sources = (it.sources || []).concat([source]);
      it.checked = false;
    } else {
      index[k] = out.length;
      out.push({
        id: newId('s'),
        name: String(e.name).trim(),
        amount: amount,
        unit: normalizeUnit(e.unit),
        checked: false,
        sources: source ? [source] : [],
      });
    }
  });
  return flagConversions(out);
}

// Build a list from several recipes, each at the servings chosen for it.
// selections: [{ recipe, servings }]
export function buildFromRecipes(selections, existing) {
  var list = existing || [];
  selections.forEach(function (sel) {
    var r = sel.recipe;
    var scaled = scaleIngredients(r.ingredients, r.servings, sel.servings || r.servings);
    list = mergeInto(list, scaled, r.name);
  });
  return list;
}

export function toggleChecked(list, id) {
  return list.map(function (it) {
    return it.id === id ? Object.assign({}, it, { checked: !it.checked }) : it;
  });
}

export function removeItem(list, id) {
  return flagConversions(list.filter(function (it) { return it.id !== id; }));
}

export function clearChecked(list) {
  return flagConversions(list.filter(function (it) { return !it.checked; }));
}
