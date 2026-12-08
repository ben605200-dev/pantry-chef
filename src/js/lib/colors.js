// Accent colours and hex validation.

export var ACCENTS = [
  { id: 'orange', name: 'Orange', light: '#ea580c', dark: '#fb923c' },
  { id: 'blue', name: 'Blue', light: '#2f6fed', dark: '#5b8cff' },
  { id: 'teal', name: 'Teal', light: '#0d9488', dark: '#2dd4bf' },
  { id: 'purple', name: 'Purple', light: '#7c3aed', dark: '#a78bfa' },
  { id: 'pink', name: 'Pink', light: '#db2777', dark: '#f472b6' },
  { id: 'green', name: 'Green', light: '#16a34a', dark: '#4ade80' },
];

// 3 or 6 hex digits, with or without '#'. Nothing else.
export function isValidHex(input) {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(input == null ? '' : input).trim());
}

// '#AbC' -> '#aabbcc'. Returns null for anything invalid.
export function normalizeHex(input) {
  if (!isValidHex(input)) return null;
  var h = String(input).trim().replace('#', '').toLowerCase();
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return '#' + h;
}

export function hexError(input) {
  if (isValidHex(input)) return '';
  return 'Use 3 or 6 hex digits, like #e53 or #ea580c.';
}

function channel(c) {
  var v = c / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function luminance(hex) {
  var h = normalizeHex(hex);
  if (!h) return 0;
  var r = parseInt(h.slice(1, 3), 16);
  var g = parseInt(h.slice(3, 5), 16);
  var b = parseInt(h.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a, b) {
  var la = luminance(a);
  var lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// Text colour to put on an accent background: white where it reads well
// enough for bold button text, else near-black.
export function accentText(hex) {
  return contrast(hex, '#ffffff') >= 3 ? '#ffffff' : '#1c1917';
}

// Accent for a mode. setting is a preset id or a custom hex.
export function resolveAccent(setting, mode) {
  for (var i = 0; i < ACCENTS.length; i++) {
    if (ACCENTS[i].id === setting) return mode === 'dark' ? ACCENTS[i].dark : ACCENTS[i].light;
  }
  return normalizeHex(setting) || (mode === 'dark' ? ACCENTS[0].dark : ACCENTS[0].light);
}

export function accentName(setting) {
  for (var i = 0; i < ACCENTS.length; i++) if (ACCENTS[i].id === setting) return ACCENTS[i].name;
  return normalizeHex(setting) ? 'Custom' : ACCENTS[0].name;
}

// Mix two hex colours. t = 0 gives a, t = 1 gives b.
export function mixHex(a, b, t) {
  var x = normalizeHex(a);
  var y = normalizeHex(b);
  if (!x || !y) return x || y || '#000000';
  var out = '#';
  for (var i = 1; i < 7; i += 2) {
    var v = Math.round(parseInt(x.slice(i, i + 2), 16) * (1 - t) + parseInt(y.slice(i, i + 2), 16) * t);
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}
