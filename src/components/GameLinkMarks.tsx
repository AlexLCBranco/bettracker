'use client';

import type { GameMark } from '@/lib/boxScore';

/**
 * BT-42 / BT-74: one small mark per game page link, opening it in a new tab: the pasted ones, then the ones worked
 * out (BOX, HJ, HR, CAL, BOARD, DB, DK, BBI, WP, SS, FM). Nothing at all when there is none. Same line box as the text: no row gets taller.
 */
export function GameLinkMarks({ links }: { links: GameMark[] }) {
  return (
    <span className="ml-1 inline-flex gap-0.5 align-baseline" data-testid="game-links">
      {links.map((l) => (
        <a
          key={`${l.site}|${l.url}`}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded bg-sky-950 px-1 text-[10px] font-semibold leading-4 text-sky-300 hover:bg-sky-800 hover:text-white"
          title={l.title}
          aria-label={l.title}
          data-testid="game-link"
          data-site={l.site}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {l.mark}
        </a>
      ))}
    </span>
  );
}
