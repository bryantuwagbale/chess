// The app's own menu and calendar, in place of the iPhone's: a button that shows what is chosen, and a list or a month that opens at it.
// Use this for every menu, so they all look like the rest of the app.
import { h, $ } from './stage.js';
import { icon } from './icons.js';
import { tactile } from './feel.js';
import { calm } from './motion.js';
import { today } from './store.js';

// items: [{ v, t, ic, n }]: value, name, icon, and a number shown at the end. on(v) when another one is chosen.
export function picker(id, label, items, v, on) {
  const b = h('button', { type: 'button', id, class: 'picker', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', onclick: () => open(b, on) }, h('span', { class: 'vh' }, label + ': '), h('span', { class: 'now' }), icon('expand_more'));
  b.label = label; set(b, items, v); return tactile(b);
}
// Another choice or other numbers, without rebuilding the button.
export function set(b, items, v) { b.items = items; b.value = v; const t = items.find(x => x.v === v)?.t || '', now = b.querySelector('.now'); if (now.textContent !== t) now.textContent = t; }

function open(b, on) {
  const row = x => tactile(h('button', { type: 'button', role: 'option', 'aria-selected': String(x.v === b.value), 'data-v': x.v, onclick: () => { shut(); if (x.v !== b.value) on(x.v); } }, icon(x.ic), h('span', {}, x.t), x.n !== undefined && h('small', {}, x.n.toLocaleString('en-US')), x.v === b.value && icon('check', 'on')));
  const d = h('dialog', { class: 'menu', role: 'listbox', 'aria-label': b.label }, b.items.map(row)), shut = drop(b, d, d.querySelector('[aria-selected=true]') || d.firstChild);
  d.addEventListener('keydown', e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key], L = [...d.children]; if (k) { e.preventDefault(); L[(L.indexOf(document.activeElement) + k + L.length) % L.length].focus(); } });
}

// Opens d at its button: under it, or over it when there is no room above the tabs. Returns what closes it.
function drop(b, d, first) {
  let gone = false;
  const place = () => { // the page may still be scrolling to a card: it stays at its button
    const r = b.getBoundingClientRect(), H = d.offsetHeight, up = r.bottom + 6 + H > $('nav').getBoundingClientRect().top && r.top - 6 - H > 0;
    d.classList.toggle('up', up); d.style.top = `${Math.round(up ? r.top - 6 - H : r.bottom + 6)}px`; d.style.right = `${Math.max(12, Math.round(document.documentElement.clientWidth - r.right))}px`;
  };
  const shut = () => {
    if (gone) return; gone = true; removeEventListener('scroll', place); b.setAttribute('aria-expanded', 'false'); const end = () => { d.close(); d.remove(); };
    if (calm()) return end(); d.classList.remove('in'); d.classList.add('out'); setTimeout(end, 160);
  };
  d.addEventListener('click', e => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) shut(); }); // beside it
  d.addEventListener('cancel', e => { e.preventDefault(); shut(); }); // Escape
  document.body.append(d); d.showModal(); place(); b.setAttribute('aria-expanded', 'true');
  first.focus({ preventScroll: true }); d.getBoundingClientRect(); d.classList.add('in'); addEventListener('scroll', place, { passive: true }); return shut;
}

// ---- a day, in place of the iPhone's calendar. v: YYYY-MM-DD. Days before today can't be chosen.
const day = v => new Date(v + 'T12:00'), long = (d, o) => d.toLocaleDateString('en-US', o);
export function datePicker(id, label, v, on) {
  const b = h('button', { type: 'button', id, class: 'picker date', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', onclick: () => calendar(b, on) }, h('span', { class: 'vh' }, label + ': '), h('span', { class: 'now' }), icon('expand_more'));
  b.label = label; setDate(b, v); return tactile(b);
}
export function setDate(b, v) { b.value = v; const t = v ? long(day(v), { month: 'short', day: 'numeric', year: 'numeric' }) : 'Pick a day', now = b.querySelector('.now'); if (now.textContent !== t) now.textContent = t; }

function calendar(b, on) {
  const now = today(), from = day(b.value > now ? b.value : now); let y = from.getFullYear(), m = from.getMonth();
  const step = k => { const x = new Date(y, m + k, 1, 12); y = x.getFullYear(); m = x.getMonth(); draw(); }, arrow = (k, t) => tactile(h('button', { type: 'button', class: 'nav', 'aria-label': t, onclick: () => step(k) }, icon(k < 0 ? 'chevron_left' : 'chevron_right')));
  const back = arrow(-1, 'Month before'), fwd = arrow(1, 'Next month'), name = h('b', { 'aria-live': 'polite' });
  // Six weeks, always, so the calendar keeps its height and the arrows stay under the finger. The days are the same buttons in every month.
  const days = Array.from({ length: 42 }, () => tactile(h('button', { type: 'button', class: 'day', onclick: e => { const v = e.currentTarget.dataset.v; shut(); if (v !== b.value) on(v); } }, h('span', {}))));
  const draw = () => {
    name.textContent = long(new Date(y, m, 1, 12), { month: 'long', year: 'numeric' }); back.disabled = `${y}-${String(m + 1).padStart(2, '0')}` <= now.slice(0, 7); const lead = new Date(y, m, 1, 12).getDay();
    days.forEach((e, i) => { const x = new Date(y, m, i - lead + 1, 12), v = today(x); e.dataset.v = v; e.firstChild.textContent = x.getDate(); e.style.visibility = x.getMonth() === m ? '' : 'hidden'; e.disabled = v < now; e.setAttribute('aria-label', long(x, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })); e.setAttribute('aria-pressed', String(v === b.value)); e.classList.toggle('today', v === now); });
  };
  draw(); const d = h('dialog', { class: 'menu cal', 'aria-label': b.label }, h('div', { class: 'month' }, name, back, fwd), h('div', { class: 'days' }, [...'SMTWTFS'].map(t => h('i', { 'aria-hidden': 'true' }, t)), days));
  const shut = drop(b, d, days.find(e => e.dataset.v === b.value && !e.disabled) || fwd);
  d.addEventListener('keydown', e => { const k = { ArrowDown: 7, ArrowUp: -7, ArrowLeft: -1, ArrowRight: 1 }[e.key], i = days.indexOf(document.activeElement); if (k && i >= 0) { e.preventDefault(); const to = days[i + k]; if (to && !to.disabled && !to.style.visibility) to.focus(); } });
}
