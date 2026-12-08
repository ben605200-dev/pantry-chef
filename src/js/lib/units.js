// The one unit list for the whole app. Every conversion goes through it.
// kind: mass (base grams), volume (base millilitres) or count (no conversion).
// system: which display system the unit belongs to.

export var UNITS = [
  { id: 'g', label: 'g', kind: 'mass', base: 1, system: 'metric' },
  { id: 'kg', label: 'kg', kind: 'mass', base: 1000, system: 'metric' },
  { id: 'oz', label: 'oz', kind: 'mass', base: 28.349523125, system: 'us' },
  { id: 'lb', label: 'lb', kind: 'mass', base: 453.59237, system: 'us' },
  { id: 'ml', label: 'ml', kind: 'volume', base: 1, system: 'metric' },
  { id: 'l', label: 'l', kind: 'volume', base: 1000, system: 'metric' },
  { id: 'tsp', label: 'tsp', kind: 'volume', base: 4.92892159375, system: 'us' },
  { id: 'tbsp', label: 'tbsp', kind: 'volume', base: 14.78676478125, system: 'us' },
  { id: 'floz', label: 'fl oz', kind: 'volume', base: 29.5735295625, system: 'us' },
  { id: 'cup', label: 'cup', plural: 'cups', kind: 'volume', base: 236.5882365, system: 'us' },
  { id: 'pc', label: '', kind: 'count', base: 1, system: 'any' },
  { id: 'pinch', label: 'pinch', plural: 'pinches', kind: 'count', base: 1, system: 'any' },
  { id: 'clove', label: 'clove', plural: 'cloves', kind: 'count', base: 1, system: 'any' },
  { id: 'can', label: 'can', plural: 'cans', kind: 'count', base: 1, system: 'any' },
  { id: 'bunch', label: 'bunch', plural: 'bunches', kind: 'count', base: 1, system: 'any' },
];

var BY_ID = {};
UNITS.forEach(function (u) { BY_ID[u.id] = u; });

// Words people type, mapped to unit ids.
var ALIASES = {
  gram: 'g', grams: 'g', gr: 'g',
  kilogram: 'kg', kilograms: 'kg', kilo: 'kg', kilos: 'kg',
  ounce: 'oz', ounces: 'oz',
  pound: 'lb', pounds: 'lb', lbs: 'lb',
  millilitre: 'ml', milliliter: 'ml', millilitres: 'ml', milliliters: 'ml', mL: 'ml',
  litre: 'l', liter: 'l', litres: 'l', liters: 'l', L: 'l',
  teaspoon: 'tsp', teaspoons: 'tsp',
  tablespoon: 'tbsp', tablespoons: 'tbsp', tbs: 'tbsp',
  'fl oz': 'floz', 'fl. oz': 'floz', 'fluid ounce': 'floz', 'fluid ounces': 'floz',
  cups: 'cup',
  '': 'pc', x: 'pc', piece: 'pc', pieces: 'pc', each: 'pc',
  pinches: 'pinch', cloves: 'clove', cans: 'can', bunches: 'bunch',
};

export function getUnit(id) {
  if (id == null) return BY_ID.pc;
  if (BY_ID[id]) return BY_ID[id];
  var key = String(id).trim();
  if (BY_ID[key]) return BY_ID[key];
  if (ALIASES[key] !== undefined) return BY_ID[ALIASES[key]];
  var lower = key.toLowerCase();
  if (BY_ID[lower]) return BY_ID[lower];
  if (ALIASES[lower] !== undefined) return BY_ID[ALIASES[lower]];
  return null;
}

export function normalizeUnit(id) {
  var u = getUnit(id);
  return u ? u.id : String(id || '').trim();
}

// Label for showing next to an amount: "1 cup", "2 cups".
export function unitLabel(id, amount) {
  var u = getUnit(id);
  if (!u) return String(id || '');
  return amount > 1 && u.plural ? u.plural : u.label;
}

// Can two units be converted into each other?
export function compatible(a, b) {
  var ua = getUnit(a);
  var ub = getUnit(b);
  if (!ua || !ub) return normalizeUnit(a) === normalizeUnit(b);
  if (ua.kind === 'count' || ub.kind === 'count') return ua.id === ub.id;
  return ua.kind === ub.kind;
}

// Convert amount from one unit to another. Returns null when not possible.
export function convert(amount, from, to) {
  var uf = getUnit(from);
  var ut = getUnit(to);
  if (!uf || !ut) return normalizeUnit(from) === normalizeUnit(to) ? amount : null;
  if (!compatible(uf.id, ut.id)) return null;
  return (amount * uf.base) / ut.base;
}

// Pick a readable unit in the chosen system ('metric' or 'us') for display.
// Returns { amount, unit }. Count units are left as they are.
export function toSystem(amount, unit, system) {
  var u = getUnit(unit);
  if (!u || u.kind === 'count') return { amount: amount, unit: u ? u.id : unit };
  // Spoons are used in metric kitchens too: keep them as they are.
  if (system !== 'us' && (u.id === 'tsp' || u.id === 'tbsp')) return { amount: amount, unit: u.id };
  var base = amount * u.base;
  var target;
  if (u.kind === 'mass') {
    if (system === 'us') target = base >= 453.59237 ? 'lb' : 'oz';
    else target = base >= 1000 ? 'kg' : 'g';
  } else {
    if (system === 'us') {
      if (base < 14.7) target = 'tsp';
      else if (base < 59) target = 'tbsp';
      else target = 'cup';
    } else {
      target = base >= 1000 ? 'l' : 'ml';
    }
  }
  return { amount: base / BY_ID[target].base, unit: target };
}
