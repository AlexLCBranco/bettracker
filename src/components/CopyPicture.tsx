'use client';

// BT-381: "Copy picture" on a section or a table that is on the page already: what is drawn there goes on the clipboard as it is,
// with its title and the filters in force. What is no part of the picture (buttons, switches) has `data-no-picture`.

import { createContext, useContext, useState } from 'react';
import { pictureLine, type InForce } from '@/lib/pictureLine';
import { useApp } from './AppProvider';
import { copyPng } from './copyAsImage';
import { PICTURE_COPIED, sectionPng } from './picture';

const Filters = createContext<InForce | null>(null);
/** What Analytics' switches say, for every picture made on the page. */
export const PictureFilters = Filters.Provider;

/**
 * `what`: the picture's title. `also`: the section's own switches. `over`: it does not follow the page's (the swing list is all time).
 * The negative margin: a table that scrolls stands beside a float taller than its title, and would be drawn narrower.
 * The picture is of the nearest `data-picture` around it, else of its section.
 */
export function CopyPicture({ what, also, over, className = 'float-right -mb-2 ml-3' }: { what: string; also?: (string | false | null | undefined)[]; over?: Partial<InForce>; className?: string }) {
  const { notify } = useApp();
  const filters = useContext(Filters);
  const [busy, setBusy] = useState(false);
  const copy = async (button: HTMLElement) => {
    const node = button.closest<HTMLElement>('[data-picture], section');
    if (busy || !node) return;
    setBusy(true);
    try {
      await copyPng(() => sectionPng(node, what, filters ? pictureLine({ ...filters, ...over }, also) : ''));
      notify(PICTURE_COPIED);
    } catch (e) {
      notify(`Could not copy the picture: ${(e as Error).message}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className={`shrink-0 whitespace-nowrap rounded border border-zinc-700 px-2 py-0.5 text-xs font-normal leading-4 text-zinc-300 hover:border-zinc-500 hover:text-white ${className}`}
      title="Copy this as a picture (paste it anywhere)"
      aria-label={`Copy picture: ${what}`}
      aria-busy={busy}
      onClick={(e) => void copy(e.currentTarget)}
      data-no-picture
      data-testid="copy-section"
    >
      {busy ? 'Copying…' : 'Copy picture'}
    </button>
  );
}
