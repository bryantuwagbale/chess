// Runs in the page: every line of text a person can't read in full, as { what, text, px }. test_screens.py asks this on every screen.
//   something cuts it: a box that hides what doesn't fit, "…", or the edge of the screen
//   it sticks out of its own box, or is wider than the field it is typed in
//   a floating bar hides it, and the page can't scroll any further to get it out from under there
//   another text is on the same spot
// Text that scrolls into view counts as readable.
() => {
  const out = [], lines = [], page = document.documentElement, W = page.clientWidth, H = innerHeight, root = document.querySelector('dialog[open]') || document.body;
  const atTop = scrollY < 2, atEnd = scrollY + H > page.scrollHeight - 2, pen = document.createElement('canvas').getContext('2d');
  const isSvg = el => el instanceof SVGElement, tag = el => el.id ? '#' + el.id : el.localName + (el.classList[0] ? '.' + el.classList[0] : '');
  const name = el => { const near = el.parentElement?.closest('[id], [class]'); return el.id || !near || near === document.body ? tag(el) : `${tag(near)} ${tag(el)}`; };
  const boxOf = el => { const r = el.getBoundingClientRect(), x = r.left + el.clientLeft, y = r.top + el.clientTop; return isSvg(el) ? r : { left: x, right: x + el.clientWidth, top: y, bottom: y + el.clientHeight }; };
  const barOf = el => { for (let a = el; a && a !== root; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) return a; return null; };
  const seen = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const font = s => `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;

  // The first thing wrong with a line, as [what, px]
  const trouble = ({ el, bar, left, right, top, bottom, width, size }) => {
    // From the text outward: each box around it cuts it, scrolls it, or lets it be. Past a box that scrolls, only that box has to be in view.
    const see = { left, right, top, bottom }; let fixed = false;
    for (let a = el; a && a !== document.body && !fixed; a = a.parentElement) {
      if (isSvg(a) && (a.localName !== 'svg' || a.ownerSVGElement)) continue; const s = getComputedStyle(a), b = boxOf(a);
      for (const [from, to, how, at, all] of [['left', 'right', s.overflowX, a.scrollLeft, a.scrollWidth], ['top', 'bottom', s.overflowY, a.scrollTop, a.scrollHeight]]) {
        if (how === 'visible') continue; const scrolls = how === 'auto' || how === 'scroll';
        const low = scrolls ? b[from] - at : b[from], high = scrolls ? low + all : b[to], over = Math.max(low - see[from], see[to] - high);
        if (over > 1) return [s.textOverflow === 'ellipsis' ? `ends in … in ${name(a)}` : `is cut off by ${name(a)}`, over];
        if (scrolls) { see[from] = b[from]; see[to] = b[to]; }
      }
      fixed = s.position === 'fixed';
    }
    const off = Math.max(-see.left, see.right - W, ...(fixed ? [-see.top, see.bottom - H] : [-see.top - scrollY])); if (off > 1) return [`goes off the screen in ${name(el)}`, off];

    if (!isSvg(el)) {
      let own = el; while (getComputedStyle(own).display === 'inline') own = own.parentElement;
      for (const box of [own, getComputedStyle(own).position === 'absolute' && own.offsetParent]) {
        if (!box || getComputedStyle(box).overflowX !== 'visible') continue;
        const b = boxOf(box), over = Math.max(right - b.right, b.left - left); if (over > Math.max(1, size * .04)) return [`sticks out of ${name(box)}`, over];
      }
    }

    if (bottom < 0 || top > H) return null;
    const y = (top + bottom) / 2, stack = document.elementsFromPoint(Math.min(W - 1, Math.max(1, (left + right) / 2)), y), above = stack.slice(0, Math.max(0, stack.findIndex(e => e.contains(el)))).map(barOf).find(b => b && b !== bar);
    if (above && (bar ? getComputedStyle(bar).position === 'fixed' : (atEnd && y > H / 2) || (atTop && y < H / 2))) return [`is hidden behind ${name(above)}`, width];
    return null;
  };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    const text = node.data.replace(/\s+/g, ' ').trim(), el = node.parentElement;
    if (!text || el.closest('script, style, noscript, select, textarea, .vh') || !seen(el)) continue;
    // Letters are lower than their line, so measuring the line itself would give false alarms
    const style = getComputedStyle(el); pen.font = font(style);
    const bar = barOf(el), size = parseFloat(style.fontSize), ink = pen.measureText(text), up = ink.fontBoundingBoxAscent, tall = up + ink.fontBoundingBoxDescent, range = document.createRange(); range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const k = r.height / tall, line = { text, node, el, bar, size, width: r.width, left: r.left, right: r.right, top: r.top + (up - ink.actualBoundingBoxAscent) * k, bottom: r.top + (up + ink.actualBoundingBoxDescent) * k };
      const found = trouble(line); if (found) out.push({ what: found[0], text, px: Math.round(found[1]) }); else lines.push(line);
    }
  }
  lines.forEach((a, i) => lines.slice(i + 1).forEach(b => {
    if (a.node === b.node || a.bar !== b.bar) return;
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (x > 1.5 && y > 1.5) out.push({ what: `is on top of "${b.text}" in ${name(a.el)}`, text: a.text, px: Math.round(x) });
  }));

  // Fields: what is typed, chosen or suggested in them
  for (const el of root.querySelectorAll('select, input:not([type=radio], [type=checkbox], [type=file], [type=date])')) {
    const text = el.localName === 'select' ? el.selectedOptions[0]?.text : el.value || el.placeholder; if (!text || !seen(el)) continue;
    const s = getComputedStyle(el); pen.font = font(s); const over = pen.measureText(text).width - (el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight));
    if (over > 1) out.push({ what: `is wider than its field ${name(el)}`, text, px: Math.round(over) });
  }
  return out;
}
