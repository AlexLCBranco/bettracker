'use client';

// BT-318: the head of an NBA player's page: his face and number at the left of the way back and his name, who he is under it (src/lib/playerBio.ts).
// Not sure who he is, or the file unreadable: the name alone, as for anyone else.

import { useEffect, useState, type ReactNode } from 'react';
import { withBase } from '@/lib/base';
import { todayISO } from '@/lib/dates';
import { bioLine, type PlayerBio } from '@/lib/playerBio';
import { namesOf } from '@/lib/nicknames';
import { isNbaSport } from '@/lib/nbaBets';
import type { Who } from '@/lib/who';
import { useApp } from './AppProvider';

interface Found {
  /** The address it answers: another name joined since asks again. */
  url: string;
  player: PlayerBio | null;
  season: string;
}

export function PlayerHead({ who, back, children }: { who: Who; back: ReactNode; children: ReactNode }) {
  const { sameNames } = useApp();
  const [found, setFound] = useState<Found | null>(null);
  const [broken, setBroken] = useState('');
  const url = who.kind === 'player' && isNbaSport(who.sport) ? withBase(`/api/player-bio?${new URLSearchParams(namesOf(who.id, sameNames).map((n) => ['name', n]))}`) : null;
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch(url)
      .then((r) => (r.ok ? (r.json() as Promise<Omit<Found, 'url'>>) : null))
      .then((d) => live && d && setFound({ ...d, url }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [url]);
  const player = found && found.url === url ? found.player : null;
  if (!player)
    return (
      <div className="space-y-4">
        {back}
        {children}
      </div>
    );
  const face = player.face && player.face !== broken ? player.face : null;
  return (
    <div className="flex items-center gap-4">
      {(face || player.number) && (
        // no taller than the three lines beside it: a taller head pushes the tables down, and their popups open over the tiles
        <div className="relative shrink-0" data-no-picture data-testid="who-face">
          {/* eslint-disable-next-line @next/next/no-img-element -- ESPN's server already sends it small */}
          {face && <img src={face} alt={player.name} width={96} height={70} referrerPolicy="no-referrer" className="h-[70px] w-24 rounded-lg bg-zinc-800 object-cover" onError={() => setBroken(face)} />}
          {player.number && <span className={`font-semibold tabular-nums text-zinc-100 ${face ? 'absolute -bottom-1 -right-1 rounded bg-zinc-950 px-1 text-xs ring-1 ring-zinc-700' : 'text-xl'}`}>#{player.number}</span>}
        </div>
      )}
      <div className="min-w-0 space-y-0.5">
        {back}
        {children}
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-zinc-300" data-testid="who-bio">
          {bioLine(player, todayISO(), found!.season).map((p, i) => (
            <span key={p.key} title={p.title}>
              {i > 0 && <span className="mr-1.5 text-zinc-600">·</span>}
              {p.href ? (
                <a href={p.href} target="_blank" rel="noopener noreferrer" className="underline decoration-zinc-600 underline-offset-2 hover:text-white">
                  {p.text}
                </a>
              ) : (
                p.text
              )}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
