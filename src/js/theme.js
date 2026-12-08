// Applies appearance, accent colour and reduce motion. The resolved colour
// variables are also saved to pc.theme so index.html can apply them before
// the first paint on the next launch.
import { resolveAccent, accentText, mixHex } from './lib/colors.js';
import { native } from './native.js';

var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
var motionMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
var current = null;

export function isDark(settings) {
  if (settings.appearance === 'dark') return true;
  if (settings.appearance === 'light') return false;
  return !!(media && media.matches);
}

function varsFor(settings, mode) {
  var accent = resolveAccent(settings.accent, mode);
  var bg = mode === 'dark' ? '#1c1917' : '#faf7f4';
  return {
    '--accent': accent,
    '--accent-text': accentText(accent),
    '--accent-soft': mode === 'dark' ? mixHex(accent, bg, 0.82) : mixHex(accent, '#ffffff', 0.93),
    '--accent-strong': mode === 'dark' ? mixHex(accent, '#ffffff', 0.35) : mixHex(accent, '#000000', 0.35),
  };
}

export function applyTheme(settings) {
  current = settings;
  var root = document.documentElement;
  var mode = isDark(settings) ? 'dark' : 'light';
  root.setAttribute('data-theme', mode);
  var saved = { light: varsFor(settings, 'light'), dark: varsFor(settings, 'dark') };
  var vars = saved[mode];
  Object.keys(vars).forEach(function (k) { root.style.setProperty(k, vars[k]); });
  root.classList.toggle('reduce-motion', !!settings.reduceMotion);
  try { localStorage.setItem('pc.theme', JSON.stringify(saved)); } catch (e) { /* ignore */ }
  native.setSystemBars(cssVar('--bg'), mode !== 'dark');
}

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// Cook mode has a dark background in both themes.
export function setCookBars(on) {
  if (on) native.setSystemBars(cssVar('--cook-bg'), false);
  else if (current) applyTheme(current);
}

export function motionReduced() {
  return !!((current && current.reduceMotion) || (motionMedia && motionMedia.matches));
}

export function watchSystemTheme(onChange) {
  if (media && media.addListener) {
    media.addListener(function () {
      if (current && current.appearance === 'system') {
        applyTheme(current);
        onChange();
      }
    });
  }
}
