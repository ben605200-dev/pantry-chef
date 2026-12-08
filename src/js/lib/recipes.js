// Recipe helpers: scaling, amount formatting and display conversion.
import { getUnit, toSystem, unitLabel } from './units.js';

var FRACTIONS = [
  [1, 8], [1, 4], [1, 3], [3, 8], [1, 2], [5, 8], [2, 3], [3, 4], [7, 8],
];

function trimDecimal(n, places) {
  var s = n.toFixed(places);
  if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

// Format a number as a kitchen fraction (1/2, 1 1/4) when it lands close to
// one, else as a short decimal. Returns '' for null or NaN.
// approx: accept a fraction within 6% of the value (for converted amounts,
// which are approximate anyway: 250 ml shows as "1 cup", not "1.06 cup").
export function formatFraction(n, approx) {
  if (n == null || isNaN(n)) return '';
  if (n < 0) return '-' + formatFraction(-n, approx);
  var tol = approx ? Math.max(0.02, n * 0.06) : 0.02;
  var whole = Math.floor(n);
  var rest = n - whole;
  if (whole > 0 && rest < tol) return String(whole);
  if (rest > 1 - tol) return String(whole + 1);
  for (var i = 0; i < FRACTIONS.length; i++) {
    var f = FRACTIONS[i];
    if (Math.abs(rest - f[0] / f[1]) < Math.min(tol, 0.06)) {
      return (whole ? whole + ' ' : '') + f[0] + '/' + f[1];
    }
  }
  return trimDecimal(n, n < 10 ? 2 : 1);
}

// Decimal style for metric weights and volumes: 800, 1.2, 12.5, 0.25.
// approx (converted amounts): 473.2 -> 475, 28.3 -> 28, 1.13 -> 1.1.
export function formatDecimal(n, approx) {
  if (n == null || isNaN(n)) return '';
  if (approx) {
    if (n >= 100) return String(Math.round(n / 5) * 5);
    if (n >= 10) return String(Math.round(n));
    return trimDecimal(n, 1);
  }
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return trimDecimal(n, 1);
  return trimDecimal(n, 2);
}

// Format an amount for its unit: fractions for US and count units,
// decimals for metric units.
export function formatAmount(n, unit, approx) {
  var u = getUnit(unit);
  if (u && u.system === 'metric') return formatDecimal(n, approx);
  return formatFraction(n, approx);
}

// "1 1/2 cup", "800 g", "2"
export function formatQuantity(n, unit, approx) {
  if (n == null || n === '' || isNaN(n)) return unitLabel(unit);
  var amt = formatAmount(n, unit, approx);
  var label = unitLabel(unit, amt === '1' ? 1 : n);
  return label ? amt + ' ' + label : amt;
}

export function scaleFactor(fromServings, toServings) {
  var from = Number(fromServings);
  var to = Number(toServings);
  if (!(from > 0) || !(to > 0)) return 1;
  return to / from;
}

// Scale every ingredient. Ingredients without an amount ("salt to taste")
// keep a null amount.
export function scaleIngredients(ingredients, fromServings, toServings) {
  var k = scaleFactor(fromServings, toServings);
  return (ingredients || []).map(function (ing) {
    var copy = Object.assign({}, ing);
    if (typeof ing.amount === 'number' && !isNaN(ing.amount)) copy.amount = ing.amount * k;
    else copy.amount = null;
    return copy;
  });
}

// Amount and unit to show, given a display system ('metric' or 'us').
// Never changes the stored recipe.
export function displayIngredient(ing, system) {
  if (ing.amount == null) return { amount: null, unit: ing.unit, text: unitLabel(ing.unit) };
  var shown = system ? toSystem(ing.amount, ing.unit, system) : { amount: ing.amount, unit: ing.unit };
  var converted = shown.unit !== ing.unit;
  return { amount: shown.amount, unit: shown.unit, text: formatQuantity(shown.amount, shown.unit, converted) };
}

// Parse what a person types in an amount field: "1 1/2", "3/4", "0,5", "2".
export function parseAmount(text) {
  if (typeof text === 'number') return text;
  var s = String(text == null ? '' : text).trim().replace(',', '.');
  if (!s) return null;
  var m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) / Number(m[3]);
  m = s.match(/^(\d+)\/(\d+)$/);
  if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : null;
  var n = Number(s);
  return isNaN(n) ? null : n;
}

export function newId(prefix) {
  return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function makeRecipe(fields, now) {
  var t = new Date(now == null ? Date.now() : now).toISOString();
  var f = fields || {};
  return {
    id: f.id || newId('r'),
    name: f.name || 'Untitled recipe',
    servings: f.servings > 0 ? f.servings : 4,
    prepMinutes: f.prepMinutes || 0,
    cookMinutes: f.cookMinutes || 0,
    ingredients: (f.ingredients || []).map(function (i) {
      var out = { name: i.name || '', amount: i.amount == null ? null : Number(i.amount), unit: i.unit || 'pc' };
      if (i.note) out.note = i.note;
      if (i.pantryItemId) out.pantryItemId = i.pantryItemId;
      return out;
    }),
    steps: (f.steps || []).map(function (s) {
      var out = { text: s.text || '' };
      if (s.timerSeconds > 0) out.timerSeconds = Math.round(s.timerSeconds);
      return out;
    }),
    tags: (f.tags || []).slice(),
    createdAt: f.createdAt || t,
    updatedAt: t,
  };
}

export function duplicateRecipe(recipe, now) {
  var copy = JSON.parse(JSON.stringify(recipe));
  copy.id = newId('r');
  copy.name = recipe.name + ' (copy)';
  copy.createdAt = null;
  return makeRecipe(copy, now);
}

export function filterRecipes(recipes, query, tag) {
  var q = String(query || '').trim().toLowerCase();
  return recipes.filter(function (r) {
    if (tag && tag !== 'All' && (r.tags || []).indexOf(tag) < 0) return false;
    if (!q) return true;
    if (r.name.toLowerCase().indexOf(q) >= 0) return true;
    if ((r.tags || []).some(function (t) { return t.toLowerCase().indexOf(q) >= 0; })) return true;
    return (r.ingredients || []).some(function (i) { return i.name.toLowerCase().indexOf(q) >= 0; });
  });
}

export function allTags(recipes) {
  var seen = {};
  var out = [];
  recipes.forEach(function (r) {
    (r.tags || []).forEach(function (t) {
      if (!seen[t]) { seen[t] = true; out.push(t); }
    });
  });
  return out.sort();
}
