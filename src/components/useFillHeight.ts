'use client';

// BT-91 / BT-92: a box as tall as the window leaves under its top, minus the padding, borders and margins below it up to
// <main>, so the page itself never scrolls (the box scrolls inside, or its rows share the height).

import { useLayoutEffect, useState, type RefObject } from 'react';

/** Room below the box: every ancestor's bottom padding, border and margin (a negative one gives room back), up to and including <main>. */
function roomBelow(el: HTMLElement): number {
  let sum = 0;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    sum += parseFloat(s.paddingBottom) + parseFloat(s.borderBottomWidth) + parseFloat(s.marginBottom);
    if (p.tagName === 'MAIN') break;
  }
  return sum;
}

export function useFillHeight(ref: RefObject<HTMLElement | null>, min = 320): number | undefined {
  const [h, setH] = useState<number>();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      setH(Math.max(min, Math.floor(window.innerHeight - top - roomBelow(el))));
    };
    fit();
    window.addEventListener('resize', fit);
    // what sits above may change height (the month line wrapping): follow it
    const ro = new ResizeObserver(fit);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => {
      window.removeEventListener('resize', fit);
      ro.disconnect();
    };
  }, [ref, min]);
  return h;
}
