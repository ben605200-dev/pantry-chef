import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFraction, formatAmount, formatQuantity, scaleIngredients, scaleFactor,
  displayIngredient, parseAmount, makeRecipe, duplicateRecipe, filterRecipes, allTags,
} from '../src/js/lib/recipes.js';
import { convert, toSystem, compatible, getUnit, UNITS } from '../src/js/lib/units.js';

test('fractions: whole numbers and common fractions', () => {
  assert.equal(formatFraction(2), '2');
  assert.equal(formatFraction(0.5), '1/2');
  assert.equal(formatFraction(1.25), '1 1/4');
  assert.equal(formatFraction(0.333), '1/3');
  assert.equal(formatFraction(2.75), '2 3/4');
  assert.equal(formatFraction(0.125), '1/8');
  assert.equal(formatFraction(1.995), '2');
});

test('fractions fall back to decimals when no fraction is close', () => {
  assert.equal(formatFraction(1.43), '1.43');
  assert.equal(formatFraction(12.43), '12.4');
});

test('metric amounts use decimals, US and counts use fractions', () => {
  assert.equal(formatAmount(1.5, 'kg'), '1.5');
  assert.equal(formatAmount(1200, 'g'), '1200');
  assert.equal(formatAmount(1.5, 'cup'), '1 1/2');
  assert.equal(formatAmount(1.5, 'pc'), '1 1/2');
  assert.equal(formatQuantity(800, 'g'), '800 g');
  assert.equal(formatQuantity(2, 'pc'), '2');
  assert.equal(formatQuantity(0.75, 'cup'), '3/4 cup');
  assert.equal(formatQuantity(1.5, 'cup'), '1 1/2 cups');
  assert.equal(formatQuantity(2, 'clove'), '2 cloves');
});

test('scaling multiplies every amount and leaves blanks alone', () => {
  const ings = [
    { name: 'Chicken thighs', amount: 800, unit: 'g' },
    { name: 'Lemons', amount: 2, unit: 'pc' },
    { name: 'Salt', amount: null, unit: 'pinch' },
  ];
  const scaled = scaleIngredients(ings, 4, 6);
  assert.equal(scaled[0].amount, 1200);
  assert.equal(scaled[1].amount, 3);
  assert.equal(scaled[2].amount, null);
  assert.equal(ings[0].amount, 800, 'stored recipe is not changed');
  assert.equal(formatAmount(scaleIngredients([{ amount: 1, unit: 'cup' }], 4, 5)[0].amount, 'cup'), '1 1/4');
  assert.equal(scaleFactor(0, 4), 1);
});

test('unit conversion', () => {
  assert.equal(convert(1, 'kg', 'g'), 1000);
  assert.ok(Math.abs(convert(1, 'lb', 'oz') - 16) < 1e-9);
  assert.ok(Math.abs(convert(1, 'cup', 'tbsp') - 16) < 1e-9);
  assert.ok(Math.abs(convert(3, 'tsp', 'tbsp') - 1) < 1e-9);
  assert.equal(convert(1, 'kg', 'ml'), null);
  assert.equal(convert(2, 'pc', 'pc'), 2);
  assert.equal(compatible('g', 'lb'), true);
  assert.equal(compatible('pc', 'g'), false);
  assert.equal(getUnit('Tablespoons').id, 'tbsp');
  assert.equal(getUnit('grams').id, 'g');
});

test('display system picks a readable unit', () => {
  let r = toSystem(1200, 'g', 'metric');
  assert.deepEqual([r.unit, r.amount], ['kg', 1.2]);
  r = toSystem(500, 'g', 'us');
  assert.equal(r.unit, 'lb');
  r = toSystem(100, 'g', 'us');
  assert.equal(r.unit, 'oz');
  r = toSystem(2, 'cup', 'metric');
  assert.equal(r.unit, 'ml');
  assert.ok(Math.abs(r.amount - 473.176) < 0.01);
  r = toSystem(250, 'ml', 'us');
  assert.equal(r.unit, 'cup');
  r = toSystem(5, 'ml', 'us');
  assert.equal(r.unit, 'tsp');
  r = toSystem(3, 'tbsp', 'metric');
  assert.deepEqual(r, { amount: 3, unit: 'tbsp' }, 'spoons stay spoons in metric');
  r = toSystem(3, 'pc', 'us');
  assert.deepEqual(r, { amount: 3, unit: 'pc' });
});

test('displayIngredient does not change the ingredient', () => {
  const ing = { name: 'Milk', amount: 250, unit: 'ml' };
  const shown = displayIngredient(ing, 'us');
  assert.equal(shown.text, '1 cup');
  assert.equal(ing.unit, 'ml');
  assert.equal(displayIngredient(ing, 'metric').text, '250 ml');
  assert.equal(displayIngredient({ name: 'Rice', amount: 2, unit: 'cup' }, 'metric').text, '475 ml');
  assert.equal(displayIngredient({ name: 'Flour', amount: 1, unit: 'oz' }, 'metric').text, '28 g');
});

test('every unit has a base factor and kind', () => {
  UNITS.forEach((u) => {
    assert.ok(u.base > 0, u.id);
    assert.ok(['mass', 'volume', 'count'].includes(u.kind), u.id);
  });
});

test('parseAmount reads fractions and commas', () => {
  assert.equal(parseAmount('1 1/2'), 1.5);
  assert.equal(parseAmount('3/4'), 0.75);
  assert.equal(parseAmount('0,5'), 0.5);
  assert.equal(parseAmount(''), null);
  assert.equal(parseAmount('abc'), null);
});

test('recipes: make, duplicate, filter and tags', () => {
  const now = Date.UTC(2026, 0, 1);
  const r = makeRecipe({ name: 'Banana bread', servings: 8, tags: ['Baking'], ingredients: [{ name: 'Bananas', amount: 3 }] }, now);
  assert.equal(r.createdAt, '2026-01-01T00:00:00.000Z');
  assert.equal(r.ingredients[0].unit, 'pc');
  const d = duplicateRecipe(r, now + 1000);
  assert.notEqual(d.id, r.id);
  assert.equal(d.name, 'Banana bread (copy)');
  const list = [r, makeRecipe({ name: 'Fried rice', tags: ['Quick'] }, now)];
  assert.equal(filterRecipes(list, 'banana', 'All').length, 1);
  assert.equal(filterRecipes(list, '', 'Quick')[0].name, 'Fried rice');
  assert.equal(filterRecipes(list, 'bananas').length, 1, 'searches ingredients');
  assert.deepEqual(allTags(list), ['Baking', 'Quick']);
});
