// What does not fit in a page at the window's size (BT-351, docs/NARROW.md; calendarkit's e2e/fit.ts), read from the boxes on
// screen: a page wider than the window, text cut without "…" or pushed out of its box, text over other text, controls on each
// other, a box or a control past the window's side, a part that scrolls sideways, a top bar of more than two lines. One line each.
import type { Page } from '@playwright/test';

export const misfits = (page: Page) =>
  page.evaluate(() => {
    const out = new Set<string>();
    const W = document.documentElement.clientWidth;
    const H = window.innerHeight;
    const SLACK = 2;
    const name = (el: Element) => `${el.tagName.toLowerCase()}${el.closest('[data-testid]') ? `[${el.closest('[data-testid]')!.getAttribute('data-testid')}]` : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`;
    const wide = document.scrollingElement!.scrollWidth - W;
    if (wide > 1) out.add(`the page scrolls sideways by ${wide}px`);

    const hidden = (el: Element) => !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !!el.closest('.sr-only, svg, [hidden], option, style, script, [data-testid=site-version]');
    // what lies over the page by design is read by itself: the top bar, a window, a pop-up, a sticky band
    const layers = new Map<Element, Element | null>();
    const layer = (el: Element): Element | null => {
      if (el === document.body) return null;
      const known = layers.get(el);
      if (known !== undefined) return known;
      const at = getComputedStyle(el).position;
      const own = at === 'fixed' || at === 'sticky' || el.matches('[role=dialog], [role=menu], [role=listbox]');
      const l = own || !el.parentElement ? el : layer(el.parentElement);
      layers.set(el, l);
      return l;
    };
    // the part of an element its scrolling and clipping parents let through
    const clip = (el: Element) => {
      const c = { l: -1e9, t: -1e9, r: 1e9, b: 1e9 };
      for (let p: Element | null = el; p && p !== document.documentElement; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.display === 'inline') continue; // nothing is clipped by a line of text
        const r = p.getBoundingClientRect();
        if (s.overflowX !== 'visible') Object.assign(c, { l: Math.max(c.l, r.left), r: Math.min(c.r, r.right) });
        if (s.overflowY !== 'visible') Object.assign(c, { t: Math.max(c.t, r.top), b: Math.min(c.b, r.bottom) });
        if (s.position === 'fixed') break;
      }
      return c;
    };
    const dots = (el: Element) => {
      for (let p: Element | null = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') return true;
      }
      return false;
    };
    const texts: { el: Element; l: number; t: number; r: number; b: number; on: Element | null }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement!;
      if (!n.textContent!.trim() || hidden(el)) continue;
      const c = clip(el);
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        const box = { el, l: Math.max(r.left, c.l), t: Math.max(r.top, c.t), r: Math.min(r.right, c.r), b: Math.min(r.bottom, c.b), on: layer(el) };
        if (box.r - box.l < 1 || box.b - box.t < 1) {
          if (r.right > c.r && r.top < c.b && r.bottom > c.t && !dots(el)) out.add(`pushed out of sight: ${name(el)}`);
          continue;
        }
        if ((r.right > c.r + SLACK || r.left < c.l - SLACK) && !dots(el)) out.add(`cut: ${name(el)}`);
        if (box.r > W + 1 || box.l < -1) out.add(`past the window's side: ${name(el)}`);
        // the letters are lower than their line
        const lead = (box.b - box.t) * 0.2;
        texts.push({ ...box, t: box.t + lead, b: box.b - lead });
      }
    }
    texts.sort((a, b) => a.t - b.t);
    texts.forEach((a, i) => {
      for (let j = i + 1; j < texts.length && texts[j]!.t < a.b; j++) {
        const b = texts[j]!;
        if (a.on !== b.on || a.el === b.el) continue;
        if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > SLACK && Math.min(a.b, b.b) - Math.max(a.t, b.t) > SLACK) out.add(`text over text: ${name(a.el)} and ${name(b.el)}`);
      }
    });
    for (const el of document.querySelectorAll('body *')) {
      if (el.clientWidth && el.scrollWidth > el.clientWidth + SLACK && /auto|scroll/.test(getComputedStyle(el).overflowX) && !el.matches('textarea, input') && !hidden(el)) out.add(`scrolls sideways by ${el.scrollWidth - el.clientWidth}px: ${name(el)}`);
    }
    const controls: { e: Element; r: DOMRect; on: Element | null }[] = [];
    for (const e of document.querySelectorAll('button, a, input, select, textarea')) {
      const r = e.getBoundingClientRect();
      if (!r.width || hidden(e)) continue;
      if (r.right > W + 1 || r.left < -1) out.add(`control out of reach: ${name(e)}`);
      if (e.matches('select, input:not([type=checkbox], [type=radio])') && r.width < 40) out.add(`a box too narrow to read: ${name(e)} ${e.getAttribute('aria-label') ?? ''}`);
      const c = clip(e);
      // a window's own control under or over the glass, with nothing to scroll to it
      let fixed = false;
      let scrolls = false;
      for (let p: Element | null = e; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (/auto|scroll/.test(s.overflowY)) scrolls = true;
        if (s.position === 'fixed') fixed = true;
      }
      if (fixed && !scrolls && (r.bottom > H + 1 || r.top < -1)) out.add(`control out of reach, over or under the window: ${name(e)}`);
      if (Math.min(r.right, c.r) - Math.max(r.left, c.l) > 2 && Math.min(r.bottom, c.b) - Math.max(r.top, c.t) > 2) controls.push({ e, r, on: layer(e) });
    }
    controls.sort((a, b) => a.r.top - b.r.top);
    controls.forEach((a, i) => {
      for (let j = i + 1; j < controls.length && controls[j]!.r.top < a.r.bottom - 2; j++) {
        const b = controls[j]!;
        if (a.on !== b.on || a.e.contains(b.e) || b.e.contains(a.e)) continue;
        // a link or a button laid in another one's box on purpose (a date box's arrows, a row's own link) stands inside it whole
        const inside = (x: DOMRect, y: DOMRect) => x.left >= y.left - 1 && x.right <= y.right + 1 && x.top >= y.top - 1 && x.bottom <= y.bottom + 1;
        if (inside(a.r, b.r) || inside(b.r, a.r)) continue;
        if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > SLACK && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > SLACK) out.add(`controls on each other: ${name(a.e)} and ${name(b.e)}`);
      }
    });
    const header = document.querySelector('header');
    const height = header?.getBoundingClientRect().height ?? 0;
    if (height > 100) out.add(`the top bar is ${height}px high, more than two lines`);
    return [...out];
  });
