// Tiny DOM helpers. Text is always set with textContent, never innerHTML,
// so recipe names and notes cannot inject markup.

// h('button.btn.secondary', { onclick: fn, attrs: {...} }, ['Text', childEl])
export function h(spec, props, children) {
  var parts = spec.split('.');
  var tagAndId = parts[0].split('#');
  var el = document.createElement(tagAndId[0] || 'div');
  if (tagAndId[1]) el.id = tagAndId[1];
  for (var i = 1; i < parts.length; i++) if (parts[i]) el.classList.add(parts[i]);
  if (Array.isArray(props) || typeof props === 'string' || (props && props.nodeType)) {
    children = props;
    props = null;
  }
  if (props) {
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k === 'class') String(v).split(' ').forEach(function (c) { if (c) el.classList.add(c); });
      else if (k === 'style') el.setAttribute('style', v);
      else if (k === 'attrs') Object.keys(v).forEach(function (a) { if (v[a] != null && v[a] !== false) el.setAttribute(a, v[a] === true ? '' : v[a]); });
      else if (k === 'data') Object.keys(v).forEach(function (d) { el.setAttribute('data-' + d, v[d]); });
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el[k] = v;
    });
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  if (children == null || children === false) return el;
  if (!Array.isArray(children)) children = [children];
  children.forEach(function (c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) append(el, c);
    else if (typeof c === 'string' || typeof c === 'number') el.appendChild(document.createTextNode(String(c)));
    else el.appendChild(c);
  });
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

var SVG_NS = 'http://www.w3.org/2000/svg';

// Simple stroke icons, drawn in a 24x24 box.
var ICONS = {
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12 M18 6L6 18',
};

export function icon(name, size) {
  var svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size || 20);
  svg.setAttribute('height', size || 20);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  var path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name]);
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', name === 'more' ? '3' : '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}
