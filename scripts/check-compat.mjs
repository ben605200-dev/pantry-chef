// Compatibility check for old Android WebViews (Android 9, Chrome 70).
//
// JavaScript: every file under src/ (and inline <script> in HTML) is run
// through @babel/preset-env targeting Chrome 70. If preset-env would change
// anything, the code uses syntax newer than Chrome 70 and the check fails.
// It also rejects syntax preset-env does not transform: top-level await,
// private class members and BigInt.
//
// CSS: rejects flexbox `gap`, :focus-visible, `inset`, dvh/svh/lvh,
// aspect-ratio, and env(safe-area-inset-*) without a fallback.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from '@babel/core';
import presetEnv from '@babel/preset-env';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const TARGETS = { chrome: '70' };
const errors = [];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const forbidSyntax = () => ({
  visitor: {
    PrivateName(path) { throw path.buildCodeFrameError('Private class members need Chrome 74+'); },
    BigIntLiteral(path) { throw path.buildCodeFrameError('BigInt needs Chrome 67+ and cannot be polyfilled'); },
    AwaitExpression(path) {
      if (!path.getFunctionParent()) throw path.buildCodeFrameError('Top-level await needs Chrome 89+');
    },
    ImportExpression(path) { throw path.buildCodeFrameError('Avoid dynamic import() on old WebViews'); },
  },
});

function checkJs(code, file) {
  const base = { configFile: false, babelrc: false, sourceType: 'module', filename: file, compact: false, comments: false };
  try {
    const plain = transformSync(code, { ...base, plugins: [forbidSyntax] }).code;
    const env = transformSync(code, { ...base, presets: [[presetEnv, { targets: TARGETS, modules: false }]] }).code;
    if (plain !== env) {
      const a = plain.split('\n');
      const b = env.split('\n');
      let i = 0;
      while (i < a.length && a[i] === b[i]) i++;
      errors.push(file + ': uses syntax newer than Chrome 70. Babel would rewrite:\n    ' +
        (a[i] || '').trim() + '\n  as\n    ' + (b[i] || '').trim());
    }
  } catch (e) {
    errors.push(file + ': ' + e.message);
  }
}

const CSS_RULES = [
  [/(^|[;{\s])(row-|column-)?gap\s*:/m, 'gap (flexbox gap needs Chrome 84); use margins'],
  [/:focus-visible/, ':focus-visible (needs Chrome 86)'],
  [/(^|[;{\s])inset\s*:/m, 'inset (needs Chrome 87); use top/right/bottom/left'],
  [/\d(dvh|svh|lvh|dvw|svw|lvw)\b/, 'dvh/svh units (need Chrome 108)'],
  [/aspect-ratio\s*:/, 'aspect-ratio (needs Chrome 88)'],
  [/env\(\s*safe-area-inset-[a-z]+\s*\)/, 'env(safe-area-inset-*) without a fallback value'],
];

function checkCss(css, file) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  CSS_RULES.forEach(([re, msg]) => {
    const m = clean.match(re);
    if (m) {
      const line = clean.slice(0, m.index).split('\n').length;
      errors.push(file + ':' + line + ': ' + msg);
    }
  });
}

let jsCount = 0;
let cssCount = 0;
walk(SRC).forEach((p) => {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  const ext = extname(p);
  const text = readFileSync(p, 'utf8');
  if (ext === '.js' || ext === '.mjs') { checkJs(text, rel); jsCount++; }
  if (ext === '.css') { checkCss(text, rel); cssCount++; }
  if (ext === '.html') {
    const scripts = [...text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
    scripts.forEach((m, i) => { checkJs(m[1], rel + ' (inline script ' + (i + 1) + ')'); jsCount++; });
    const styles = [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
    styles.forEach((m) => { checkCss(m[1], rel + ' <style>'); cssCount++; });
    const inline = [...text.matchAll(/style="([^"]*)"/g)].map((m) => m[1]).join(';\n');
    if (inline) checkCss(inline, rel + ' style=""');
  }
});

if (errors.length) {
  console.error('Compatibility check failed (target: Chrome 70 / Android 9 WebView):\n');
  errors.forEach((e) => console.error('- ' + e + '\n'));
  process.exit(1);
}
console.log('Compatibility check passed: ' + jsCount + ' scripts and ' + cssCount + ' stylesheets are fine for Chrome 70.');
