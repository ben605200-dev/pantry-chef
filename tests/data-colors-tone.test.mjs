import test from 'node:test';
import assert from 'node:assert/strict';
import { exportData, parseImport, exportFileName } from '../src/js/lib/data.js';
import { makeRecipe } from '../src/js/lib/recipes.js';
import { makePantryItem } from '../src/js/lib/pantry.js';
import { isValidHex, normalizeHex, hexError, accentText, resolveAccent, mixHex, ACCENTS } from '../src/js/lib/colors.js';
import { TONE, CLICK, toneDuration, renderTone, encodeWav, envelope } from '../src/js/lib/tone.js';

const now = Date.UTC(2026, 11, 8, 12);

function sampleState() {
  return {
    recipes: [makeRecipe({
      name: 'Lemon chicken with potatoes', servings: 4, prepMinutes: 15, cookMinutes: 45, tags: ['Dinner'],
      ingredients: [{ name: 'Chicken thighs', amount: 800, unit: 'g', note: 'skin on', pantryItemId: 'p1' }],
      steps: [{ text: 'Roast the potatoes.', timerSeconds: 1500 }, { text: 'Serve.' }],
    }, now)],
    pantry: [makePantryItem({ id: 'p1', name: 'Chicken thighs', amount: 800, unit: 'g', expiry: '2026-12-10' })],
    shopping: [{ id: 's1', name: 'Potatoes', amount: 1, unit: 'kg', checked: false }],
    settings: { appearance: 'dark', accent: 'teal' },
  };
}

test('export then import gives back the same data', () => {
  const state = sampleState();
  const json = exportData(state, now);
  const back = parseImport(json);
  assert.deepEqual(back.recipes, state.recipes);
  assert.deepEqual(back.pantry, state.pantry);
  assert.deepEqual(back.shopping, state.shopping);
  assert.deepEqual(back.settings, state.settings);
  // and a second round trip is stable
  assert.equal(exportData(back, now), json);
});

test('import rejects other files with a clear message', () => {
  assert.throws(() => parseImport('not json'), /not valid JSON/);
  assert.throws(() => parseImport('{"hello":1}'), /not a Pantry Chef export/);
  assert.throws(() => parseImport('{"format":"pantry-chef","version":99,"recipes":[],"pantry":[]}'), /newer version/);
  assert.throws(() => parseImport('{"format":"pantry-chef","version":1}'), /missing recipes/);
});

test('export file name', () => {
  assert.match(exportFileName(now), /^pantry-chef-2026-12-0[89]\.json$/);
});

test('hex colour validation: 3 or 6 digits only', () => {
  ['#fff', 'fff', '#EA580C', 'ea580c', ' #0d9488 '].forEach((h) => assert.ok(isValidHex(h), h));
  ['#ffff', '#ff', '#gggggg', 'red', '', null, '#12345', '#1234567', 'rgb(0,0,0)'].forEach((h) =>
    assert.ok(!isValidHex(h), String(h)));
  assert.equal(normalizeHex('#AbC'), '#aabbcc');
  assert.equal(normalizeHex('nope'), null);
  assert.equal(hexError('#ea580c'), '');
  assert.match(hexError('#ea58'), /3 or 6 hex digits/);
});

test('accent presets and readable accent text', () => {
  assert.equal(ACCENTS.length, 6);
  assert.equal(resolveAccent('orange', 'light'), '#ea580c');
  assert.equal(resolveAccent('orange', 'dark'), '#fb923c');
  assert.equal(resolveAccent('#123', 'dark'), '#112233');
  assert.equal(accentText('#ea580c'), '#ffffff');
  assert.equal(accentText('#4ade80'), '#1c1917');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(mixHex('#ea580c', '#000000', 0), '#ea580c');
});

test('tone: two or three soft beeps, about 1.5 seconds', () => {
  assert.ok(TONE.beeps.length >= 2 && TONE.beeps.length <= 3);
  const d = toneDuration(TONE);
  assert.ok(d >= 1.3 && d <= 1.7, 'duration ' + d);
  for (let i = 1; i < TONE.beeps.length; i++) {
    const prev = TONE.beeps[i - 1];
    assert.ok(TONE.beeps[i].start >= prev.start + prev.duration, 'beeps do not overlap');
  }
  assert.ok(toneDuration(CLICK) < 0.1, 'click is short');
});

test('tone: rendered samples stay in range, fade to silence, follow volume', () => {
  const rate = 8000;
  const s = renderTone(rate, 1);
  assert.equal(s.length, Math.ceil(toneDuration(TONE) * rate) + 1);
  let peak = 0;
  for (const x of s) peak = Math.max(peak, Math.abs(x));
  assert.ok(peak > 0.3 && peak <= 1, 'peak ' + peak);
  assert.ok(Math.abs(s[s.length - 1]) < 0.01, 'ends silent');
  // gap between beep 1 and 2 is silent
  const gap = Math.floor(0.38 * rate);
  assert.ok(Math.abs(s[gap]) < 1e-6);
  const quiet = renderTone(rate, 0.5);
  let qpeak = 0;
  for (const x of quiet) qpeak = Math.max(qpeak, Math.abs(x));
  assert.ok(Math.abs(qpeak - peak / 2) < 1e-6);
  assert.equal(envelope(0, 0.3, 0.015), 0);
  assert.equal(envelope(0.3, 0.3, 0.015), 0);
});

test('tone: WAV encoding has a valid header', () => {
  const rate = 8000;
  const wav = encodeWav(renderTone(rate, 1), rate);
  const v = new DataView(wav.buffer);
  const str = (o, n) => String.fromCharCode(...wav.slice(o, o + n));
  assert.equal(str(0, 4), 'RIFF');
  assert.equal(str(8, 4), 'WAVE');
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), rate);
  assert.equal(v.getUint32(40, true), wav.length - 44);
});
