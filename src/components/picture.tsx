'use client';

// A picture of React content on the clipboard (BT-75 cards, BT-122 Betting tool, BT-123 the card of a bet just
// saved): the content is drawn off screen, only for the copy, then removed.

import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { canvasToBlob, renderToCanvas } from './copyAsImage';

/** Draws `element` off screen and returns its PNG. The element's own root node is what is drawn. `ratio`: PNG pixels per CSS pixel. */
export async function drawPng(element: ReactElement, ratio?: number): Promise<Blob> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;';
  document.body.appendChild(host);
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
