// Pantry: matching recipe ingredients against stock, expiry warnings and
// quick subtract.
import { convert, compatible, normalizeUnit } from './units.js';
import { newId } from './recipes.js';

export var STATUS = { ENOUGH: 'enough', LOW: 'low', MISSING: 'missing' };
export var EXPIRY_WARN_DAYS = 3;
var DAY = 24 * 60 * 60 * 1000;

// "Tomatoes" and "tomato" are the same thing for matching.
export function normalizeName(name) {
  var s = String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (/[^s]s$/.test(s) && s.length > 3) {
    if (/oes$/.test(s)) s = s.slice(0, -2);
    else if (/ies$/.test(s)) s = s.slice(0, -3) + 'y';
    else s = s.slice(0, -1);
  }
  return s;
}

export function findPantryItem(ingredient, pantry) {
  if (ingredient.pantryItemId) {
    for (var i = 0; i < pantry.length; i++) {
      if (pantry[i].id === ingredient.pantryItemId) return pantry[i];
    }
  }
  var key = normalizeName(ingredient.name);
  for (var j = 0; j < pantry.length; j++) {
    if (normalizeName(pantry[j].name) === key) return pantry[j];
  }
  return null;
}

// Check one (already scaled) ingredient against the pantry.
// Returns { status, item, have, need, short } with have/short in the
// ingredient's unit (null when the units cannot be compared).
export function checkIngredient(ingredient, pantry) {
  var item = findPantryItem(ingredient, pantry);
  var need = ingredient.amount;
  if (!item || !(item.amount > 0)) {
    return { status: STATUS.MISSING, item: item, have: 0, need: need, short: need };
  }
  if (need == null || !(need > 0)) {
    return { status: STATUS.ENOUGH, item: item, have: item.amount, need: need, short: 0 };
  }
  if (!compatible(item.unit, ingredient.unit)) {
    // We have some, but cannot tell if it is enough.
    return { status: STATUS.LOW, item: item, have: null, need: need, short: null, unitMismatch: true };
  }
  var have = convert(item.amount, item.unit, ingredient.unit);
  if (have + 1e-9 >= need) {
    return { status: STATUS.ENOUGH, item: item, have: have, need: need, short: 0 };
  }
  return { status: STATUS.LOW, item: item, have: have, need: need, short: need - have };
}

export function checkRecipe(ingredients, pantry) {
  return (ingredients || []).map(function (ing) {
    return Object.assign({ ingredient: ing }, checkIngredient(ing, pantry));
  });
}

// Summary for the library card badge.
export function pantrySummary(checks) {
  var missing = 0;
  var low = 0;
  checks.forEach(function (c) {
    if (c.status === STATUS.MISSING) missing++;
    else if (c.status === STATUS.LOW) low++;
  });
  return { missing: missing, low: low, ready: checks.length > 0 && missing === 0 && low === 0 };
}

// Shopping entries for everything that is missing or short.
export function missingToShopping(checks) {
  var out = [];
  checks.forEach(function (c) {
    if (c.status === STATUS.ENOUGH) return;
    var ing = c.ingredient;
    var amount = c.short == null ? ing.amount : c.short;
    out.push({ name: ing.name, amount: amount, unit: normalizeUnit(ing.unit) });
  });
  return out;
}

export function daysUntil(dateStr, now) {
  if (!dateStr) return null;
  var parts = String(dateStr).split('-');
  if (parts.length !== 3) return null;
  var expiry = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  var today = new Date(now == null ? Date.now() : now);
  today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((expiry.getTime() - today.getTime()) / DAY);
}

// Items that expire within `days` days (including already expired ones),
// soonest first.
export function expiringSoon(pantry, now, days) {
  var limit = days == null ? EXPIRY_WARN_DAYS : days;
  return pantry
    .map(function (item) { return { item: item, days: daysUntil(item.expiry, now) }; })
    .filter(function (x) { return x.days !== null && x.days <= limit; })
    .sort(function (a, b) { return a.days - b.days; });
}

export function expiryText(days) {
  if (days < 0) return 'expired';
  if (days === 0) return 'today';
  if (days === 1) return '1 day';
  return days + ' days';
}

// How much the minus button takes off: 1 for counts and kg/l/lb/cup,
// a sensible chunk for small units.
export function subtractStep(unit) {
  var u = normalizeUnit(unit);
  if (u === 'g' || u === 'ml') return 100;
  if (u === 'oz' || u === 'floz') return 1;
  return 1;
}

// Quick subtract. Never removes the item: at zero it is marked empty.
export function subtract(item, step) {
  var s = step == null ? subtractStep(item.unit) : step;
  var next = Math.max(0, (Number(item.amount) || 0) - s);
  next = Math.round(next * 1000) / 1000;
  return Object.assign({}, item, { amount: next, empty: next === 0 });
}

export function makePantryItem(fields) {
  var f = fields || {};
  var amount = f.amount == null || f.amount === '' ? 0 : Number(f.amount);
  return {
    id: f.id || newId('p'),
    name: String(f.name || '').trim(),
    amount: amount,
    unit: normalizeUnit(f.unit || 'pc'),
    expiry: f.expiry || null,
    group: f.group || 'Fridge and dry goods',
    empty: amount === 0,
  };
}
