// Persistence in localStorage. Everything the user makes is kept here
// between launches: recipes, pantry, shopping list, timers and settings.
import { makeRecipe } from './lib/recipes.js';
import { makePantryItem } from './lib/pantry.js';

export var KEYS = {
  recipes: 'pc.recipes',
  pantry: 'pc.pantry',
  shopping: 'pc.shopping',
  timers: 'pc.timers',
  settings: 'pc.settings',
  hints: 'pc.hints',
};

export var DEFAULT_SETTINGS = {
  appearance: 'system', // light | dark | system
  accent: 'orange',     // preset id or custom hex
  reduceMotion: false,
  defaultServings: 4,
  units: 'metric',      // metric | us
  sound: true,
  volume: 0.8,
  vibrate: true,
};

function read(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

export function save(name, value) {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(value));
  } catch (e) {
    // Storage full or blocked: keep running with the in-memory state.
  }
}

export function load() {
  var first = localStorage.getItem(KEYS.recipes) == null;
  var state = {
    recipes: read(KEYS.recipes, []),
    pantry: read(KEYS.pantry, []),
    shopping: read(KEYS.shopping, []),
    timers: read(KEYS.timers, []),
    settings: Object.assign({}, DEFAULT_SETTINGS, read(KEYS.settings, {})),
    hints: read(KEYS.hints, {}),
  };
  if (first) {
    var seed = sampleData(Date.now());
    state.recipes = seed.recipes;
    state.pantry = seed.pantry;
    save('recipes', state.recipes);
    save('pantry', state.pantry);
  }
  return state;
}

function isoDay(now, plusDays) {
  var d = new Date(now + plusDays * 86400000);
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

// Example content for the first launch, so every screen has something to
// show. The user can edit or delete all of it.
export function sampleData(now) {
  var pantry = [
    makePantryItem({ id: 'p_chicken', name: 'Chicken thighs', amount: 800, unit: 'g', expiry: isoDay(now, 4) }),
    makePantryItem({ id: 'p_lemon', name: 'Lemons', amount: 1, unit: 'pc' }),
    makePantryItem({ id: 'p_flour', name: 'Flour', amount: 0, unit: 'kg' }),
    makePantryItem({ id: 'p_milk', name: 'Milk', amount: 1, unit: 'l', expiry: isoDay(now, 2) }),
    makePantryItem({ id: 'p_spinach', name: 'Spinach', amount: 1, unit: 'bunch', expiry: isoDay(now, 3) }),
    makePantryItem({ id: 'p_rice', name: 'Rice', amount: 1, unit: 'kg' }),
    makePantryItem({ id: 'p_eggs', name: 'Eggs', amount: 6, unit: 'pc' }),
    makePantryItem({ id: 'p_oil', name: 'Olive oil', amount: 500, unit: 'ml', group: 'Spices and staples' }),
    makePantryItem({ id: 'p_soy', name: 'Soy sauce', amount: 150, unit: 'ml', group: 'Spices and staples' }),
  ];
  var recipes = [
    makeRecipe({
      name: 'Lemon chicken with potatoes', servings: 4, prepMinutes: 15, cookMinutes: 45, tags: ['Dinner'],
      ingredients: [
        { name: 'Chicken thighs', amount: 800, unit: 'g', pantryItemId: 'p_chicken' },
        { name: 'Lemons', amount: 2, unit: 'pc', pantryItemId: 'p_lemon' },
        { name: 'Potatoes', amount: 1, unit: 'kg' },
        { name: 'Olive oil', amount: 3, unit: 'tbsp', pantryItemId: 'p_oil' },
      ],
      steps: [
        { text: 'Heat the oven to 200°C (400°F).', timerSeconds: 600 },
        { text: 'Roast the potatoes until golden and tender, turning once halfway.', timerSeconds: 1500 },
        { text: 'Season the chicken with lemon zest, juice, oil and salt.' },
        { text: 'Add the chicken to the tray and roast until cooked through.', timerSeconds: 1800 },
        { text: 'Rest for 5 minutes, then serve with the potatoes.', timerSeconds: 300 },
      ],
    }, now),
    makeRecipe({
      name: 'Banana bread', servings: 8, prepMinutes: 10, cookMinutes: 60, tags: ['Baking'],
      ingredients: [
        { name: 'Ripe bananas', amount: 3, unit: 'pc' },
        { name: 'Flour', amount: 250, unit: 'g', pantryItemId: 'p_flour' },
        { name: 'Butter', amount: 100, unit: 'g' },
        { name: 'Eggs', amount: 2, unit: 'pc', pantryItemId: 'p_eggs' },
        { name: 'Sugar', amount: 0.5, unit: 'cup' },
        { name: 'Baking soda', amount: 1, unit: 'tsp' },
      ],
      steps: [
        { text: 'Heat the oven to 175°C (350°F) and line a loaf tin.' },
        { text: 'Mash the bananas, then mix in the melted butter, sugar and eggs.' },
        { text: 'Fold in the flour and baking soda until just combined.' },
        { text: 'Bake until a skewer comes out clean.', timerSeconds: 3600 },
      ],
    }, now - 1000),
    makeRecipe({
      name: 'Fried rice', servings: 2, prepMinutes: 10, cookMinutes: 12, tags: ['Quick'],
      ingredients: [
        { name: 'Cooked rice', amount: 2, unit: 'cup' },
        { name: 'Eggs', amount: 2, unit: 'pc', pantryItemId: 'p_eggs' },
        { name: 'Soy sauce', amount: 2, unit: 'tbsp', pantryItemId: 'p_soy' },
        { name: 'Spring onions', amount: 2, unit: 'pc', note: 'sliced' },
      ],
      steps: [
        { text: 'Scramble the eggs in a hot wok, then set them aside.', timerSeconds: 120 },
        { text: 'Fry the rice until it starts to crisp.', timerSeconds: 300 },
        { text: 'Add the soy sauce, eggs and spring onions and toss together.' },
      ],
    }, now - 2000),
  ];
  return { recipes: recipes, pantry: pantry };
}
