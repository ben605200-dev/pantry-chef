import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkIngredient, checkRecipe, pantrySummary, missingToShopping, expiringSoon,
  daysUntil, subtract, makePantryItem, normalizeName, STATUS,
} from '../src/js/lib/pantry.js';
import { mergeInto, buildFromRecipes, toggleChecked, removeItem, clearChecked } from '../src/js/lib/shopping.js';
import { makeRecipe } from '../src/js/lib/recipes.js';

const pantry = [
  makePantryItem({ id: 'p1', name: 'Chicken thighs', amount: 800, unit: 'g' }),
  makePantryItem({ id: 'p2', name: 'Lemon', amount: 1, unit: 'pc' }),
  makePantryItem({ id: 'p3', name: 'Flour', amount: 0, unit: 'kg' }),
  makePantryItem({ id: 'p4', name: 'Milk', amount: 1, unit: 'l' }),
];

test('pantry matching: Enough, Low, Missing', () => {
  assert.equal(checkIngredient({ name: 'Chicken thighs', amount: 800, unit: 'g' }, pantry).status, STATUS.ENOUGH);
  assert.equal(checkIngredient({ name: 'chicken thigh', amount: 0.5, unit: 'kg' }, pantry).status, STATUS.ENOUGH);
  const low = checkIngredient({ name: 'Lemons', amount: 2, unit: 'pc' }, pantry);
  assert.equal(low.status, STATUS.LOW);
  assert.equal(low.short, 1);
  assert.equal(checkIngredient({ name: 'Potatoes', amount: 1, unit: 'kg' }, pantry).status, STATUS.MISSING);
  assert.equal(checkIngredient({ name: 'Flour', amount: 200, unit: 'g' }, pantry).status, STATUS.MISSING, 'empty counts as missing');
  assert.equal(checkIngredient({ name: 'Milk', amount: 2, unit: 'cup' }, pantry).status, STATUS.ENOUGH, 'converts cups to litres');
});

test('pantry matching uses pantryItemId before the name', () => {
  const r = checkIngredient({ name: 'Something else', pantryItemId: 'p1', amount: 100, unit: 'g' }, pantry);
  assert.equal(r.status, STATUS.ENOUGH);
});

test('units that cannot be compared count as Low', () => {
  const r = checkIngredient({ name: 'Milk', amount: 2, unit: 'pc' }, pantry);
  assert.equal(r.status, STATUS.LOW);
  assert.equal(r.unitMismatch, true);
});

test('summary and missing items for the shopping list', () => {
  const checks = checkRecipe([
    { name: 'Chicken thighs', amount: 800, unit: 'g' },
    { name: 'Lemons', amount: 2, unit: 'pc' },
    { name: 'Potatoes', amount: 1, unit: 'kg' },
  ], pantry);
  assert.deepEqual(pantrySummary(checks), { missing: 1, low: 1, ready: false });
  assert.deepEqual(missingToShopping(checks), [
    { name: 'Lemons', amount: 1, unit: 'pc' },
    { name: 'Potatoes', amount: 1, unit: 'kg' },
  ]);
  assert.equal(pantrySummary(checkRecipe([{ name: 'Milk', amount: 1, unit: 'cup' }], pantry)).ready, true);
});

test('names match across simple plurals', () => {
  assert.equal(normalizeName('Potatoes'), 'potato');
  assert.equal(normalizeName('Berries'), 'berry');
  assert.equal(normalizeName(' Eggs '), 'egg');
  assert.equal(normalizeName('Glass'), 'glass');
});

test('expiry warnings within 3 days', () => {
  const now = new Date(2026, 4, 10, 15, 30).getTime();
  const items = [
    makePantryItem({ name: 'Milk', amount: 1, unit: 'l', expiry: '2026-05-12' }),
    makePantryItem({ name: 'Spinach', amount: 1, unit: 'bunch', expiry: '2026-05-13' }),
    makePantryItem({ name: 'Rice', amount: 1, unit: 'kg', expiry: '2026-09-01' }),
    makePantryItem({ name: 'Yoghurt', amount: 1, unit: 'pc', expiry: '2026-05-09' }),
    makePantryItem({ name: 'Salt', amount: 1, unit: 'kg' }),
  ];
  const soon = expiringSoon(items, now);
  assert.deepEqual(soon.map((x) => [x.item.name, x.days]), [['Yoghurt', -1], ['Milk', 2], ['Spinach', 3]]);
  assert.equal(daysUntil('2026-05-10', now), 0);
  assert.equal(daysUntil(null, now), null);
});

test('quick subtract marks empty at zero and keeps the item', () => {
  let item = makePantryItem({ name: 'Lemons', amount: 2, unit: 'pc' });
  item = subtract(item);
  assert.equal(item.amount, 1);
  item = subtract(subtract(item));
  assert.equal(item.amount, 0);
  assert.equal(item.empty, true);
  assert.equal(subtract(makePantryItem({ name: 'Flour', amount: 250, unit: 'g' })).amount, 150);
});

test('shopping list merges identical name and unit', () => {
  let list = mergeInto([], [{ name: 'Flour', amount: 200, unit: 'g' }, { name: 'Eggs', amount: 2, unit: 'pc' }], 'Banana bread');
  list = mergeInto(list, [{ name: 'flour', amount: 300, unit: 'g' }, { name: 'Egg', amount: 1, unit: 'pc' }], 'Pancakes');
  assert.equal(list.length, 2);
  assert.equal(list[0].amount, 500);
  assert.equal(list[1].amount, 3);
  assert.deepEqual(list[0].sources, ['Banana bread', 'Pancakes']);
  assert.equal(list[0].needsConversion, false);
});

test('shopping list flags the same ingredient in different units', () => {
  const list = mergeInto([], [{ name: 'Flour', amount: 200, unit: 'g' }, { name: 'Flour', amount: 1, unit: 'cup' }]);
  assert.equal(list.length, 2);
  assert.ok(list.every((i) => i.needsConversion));
  const after = removeItem(list, list[1].id);
  assert.equal(after[0].needsConversion, false, 'flag clears when the other unit goes');
});

test('build from several recipes at chosen servings', () => {
  const a = makeRecipe({ name: 'A', servings: 2, ingredients: [{ name: 'Rice', amount: 200, unit: 'g' }] });
  const b = makeRecipe({ name: 'B', servings: 4, ingredients: [{ name: 'Rice', amount: 100, unit: 'g' }] });
  const list = buildFromRecipes([{ recipe: a, servings: 4 }, { recipe: b }]);
  assert.equal(list.length, 1);
  assert.equal(list[0].amount, 500);
});

test('tick, untick on re-add, clear checked', () => {
  let list = mergeInto([], [{ name: 'Milk', amount: 1, unit: 'l' }, { name: 'Bread', amount: 1, unit: 'pc' }]);
  list = toggleChecked(list, list[0].id);
  assert.equal(list[0].checked, true);
  const readded = mergeInto(list, [{ name: 'Milk', amount: 1, unit: 'l' }]);
  assert.equal(readded[0].checked, false);
  assert.equal(readded[0].amount, 2);
  assert.deepEqual(clearChecked(list).map((i) => i.name), ['Bread']);
});
