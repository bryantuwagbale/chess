// The app's own menu, in place of the iPhone's: a button that shows what is chosen, and a list that opens under it.
// Use this for every menu, so they all look like the rest of the app.
import { h, $ } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { calm } from './motion.js';

// items: [{ v, t, ic, n }]: value, name, icon, and a number shown at the end. on(v) when another one is chosen.
export function picker(id, label, items, v, on) {
  const b = h('button', { type: 'button', id, class: 'picker', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', onclick: () => open(b, on) }, h('span', { class: 'vh' }, label + ': '), h('span', { class: 'now' }), icon('expand_more'));
  b.label = label; set(b, items, v); return tactile(b);
}
// Another choice or other numbers, without rebuilding the button.
export function set(b, items, v) { b.items = items; b.value = v; const t = items.find(x => x.v === v)?.t || '', now = b.querySelector('.now'); if (now.textContent !== t) now.textContent = t; }

function open(b, on) {
  const row = x => tactile(h('button', { type: 'button', role: 'option', 'aria-selected': String(x.v === b.value), 'data-v': x.v, onclick: () => { shut(); if (x.v !== b.value) on(x.v); } }, icon(x.ic), h('span', {}, x.t), x.n !== undefined && h('small', {}, x.n.toLocaleString('en-US')), x.v === b.value && icon('check', 'on')));
  const d = h('dialog', { class: 'menu', role: 'listbox', 'aria-label': b.label }, b.items.map(row)); let gone = false;
  const place = () => { const r = b.getBoundingClientRect(); d.style.top = `${Math.round(r.bottom + 6)}px`; d.style.right = `${Math.max(12, Math.round(document.documentElement.clientWidth - r.right))}px`; }; // the page may still be scrolling to a card: the list stays at its button
  const shut = () => {
    if (gone) return; gone = true; removeEventListener('scroll', place); b.setAttribute('aria-expanded', 'false'); const end = () => { d.close(); d.remove(); };
    if (calm()) return end(); d.classList.remove('in'); d.classList.add('out'); setTimeout(end, 160);
  };
  d.addEventListener('click', e => { if (e.target === d) shut(); }); // beside the list
  d.addEventListener('cancel', e => { e.preventDefault(); shut(); }); // Escape
  d.addEventListener('keydown', e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key], L = [...d.children]; if (k) { e.preventDefault(); L[(L.indexOf(document.activeElement) + k + L.length) % L.length].focus(); } });
  place(); document.body.append(d); d.showModal(); b.setAttribute('aria-expanded', 'true');
  (d.querySelector('[aria-selected=true]') || d.firstChild).focus({ preventScroll: true }); d.getBoundingClientRect(); d.classList.add('in'); addEventListener('scroll', place, { passive: true });
}
