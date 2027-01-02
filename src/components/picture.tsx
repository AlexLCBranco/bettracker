'use client';

// A picture of React content on the clipboard (BT-75 cards, BT-122 Betting tool, BT-123 the card of a bet just
// saved): the content is drawn off screen, only for the copy, then removed.

import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { canvasToBlob, renderToCanvas } from './copyAsImage';

function offScreen(): HTMLElement {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
  return host;
}

const words = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

const SVG_LOOKS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'vector-effect', 'font-family', 'font-size', 'font-weight', 'text-anchor'];

/** The image library copies an `<svg>` whole, without the looks its parts have from classes: they are written on the parts first. */
function keepSvgLooks(root: HTMLElement) {
  const parts = [...root.querySelectorAll<SVGElement>('svg *')];
  const looks = parts.map((el) => {
    const css = getComputedStyle(el);
    return SVG_LOOKS.map((name) => [name, css.getPropertyValue(name)] as const);
  });
  parts.forEach((el, i) => looks[i]!.forEach(([name, value]) => value && el.style.setProperty(name, value)));
}

/**
 * BT-381: a part of the page as it is drawn now, as a PNG on the app's dark background: `title` over it (in place of its own
 * heading, when that says the same), then `line`. Everything with `data-no-picture` is left out, and a table that scrolls sideways is whole.
 */
export async function sectionPng(node: HTMLElement, title: string, line: string): Promise<Blob> {
  const more = Math.max(0, ...[...node.querySelectorAll('.overflow-x-auto')].map((x) => x.scrollWidth - x.clientWidth));
  const copy = node.cloneNode(true) as HTMLElement;
  for (const el of copy.querySelectorAll('[data-no-picture]')) el.remove();
  // a copy on the page for a moment: nothing may find it by the original's names
  for (const el of [copy, ...copy.querySelectorAll('[data-testid]')]) el.removeAttribute('data-testid');
  const own = copy.querySelector('h2, h3');
  if (own && title.toLowerCase().includes(words(own))) own.remove();
  const head = document.createElement('div');
  head.style.cssText = 'margin-bottom:8px;';
  for (const [text, css] of [[title, 'font-size:16px;line-height:24px;font-weight:600;color:#fafafa;'], [line, 'font-size:12px;line-height:18px;color:#a1a1aa;']] as const) {
    if (!text) continue;
    const p = document.createElement('p');
    p.style.cssText = css;
    p.textContent = text;
    head.append(p);
  }
  copy.prepend(head);
  copy.style.width = `${node.offsetWidth + more}px`;
  const frame = document.createElement('div');
  frame.style.cssText = `width:max-content;background:#09090b;${node.classList.contains('card') ? '' : 'padding:20px;'}`;
  frame.append(copy);
  const host = offScreen();
  host.append(frame);
  try {
    await document.fonts.ready;
    keepSvgLooks(frame);
    return await canvasToBlob(await renderToCanvas(frame));
  } finally {
    host.remove();
  }
}

/** Draws `element` off screen and returns its PNG. The element's own root node is what is drawn. `ratio`: PNG pixels per CSS pixel. */
export async function drawPng(element: ReactElement, ratio?: number): Promise<Blob> {
  const host = offScreen();
  const root = createRoot(host);
  try {
    flushSync(() => root.render(element));
    await document.fonts.ready;
    return await canvasToBlob(await renderToCanvas(host.firstElementChild as HTMLElement, ratio));
  } finally {
    root.unmount();
    host.remove();
  }
}

/** What the notice says after a picture is copied (BT-122, BT-123). */
export const PICTURE_COPIED = 'Copied. Paste it anywhere.';
