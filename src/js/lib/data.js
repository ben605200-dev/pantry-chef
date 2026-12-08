// Import and export of all user data as one JSON file.
import { makeRecipe } from './recipes.js';
import { makePantryItem } from './pantry.js';

export var FORMAT = 'pantry-chef';
export var VERSION = 1;

export function exportData(state, now) {
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date(now == null ? Date.now() : now).toISOString(),
    recipes: state.recipes || [],
    pantry: state.pantry || [],
    shopping: state.shopping || [],
    settings: state.settings || {},
  }, null, 2);
}

export function exportFileName(now) {
  var d = new Date(now == null ? Date.now() : now);
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return 'pantry-chef-' + d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day + '.json';
}

// Parse and validate an export. Throws an Error with a readable message.
export function parseImport(text) {
  var data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error('This file is not valid JSON.');
  }
  if (!data || typeof data !== 'object' || data.format !== FORMAT) {
    throw new Error('This is not a Pantry Chef export file.');
  }
  if (typeof data.version !== 'number' || data.version > VERSION) {
    throw new Error('This file was made by a newer version of Pantry Chef.');
  }
  if (!Array.isArray(data.recipes) || !Array.isArray(data.pantry)) {
    throw new Error('The file is missing recipes or pantry data.');
  }
  return {
    recipes: data.recipes.filter(function (r) { return r && r.name; }).map(function (r) {
      var rec = makeRecipe(r, Date.parse(r.updatedAt) || Date.now());
      rec.updatedAt = r.updatedAt || rec.updatedAt;
      return rec;
    }),
    pantry: data.pantry.filter(function (p) { return p && p.name; }).map(makePantryItem),
    shopping: Array.isArray(data.shopping) ? data.shopping.filter(function (s) { return s && s.name; }) : [],
    settings: data.settings && typeof data.settings === 'object' ? data.settings : {},
  };
}
