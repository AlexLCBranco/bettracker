'use client';

import { anglesOf, angleText, boardLinkMark } from '@/lib/angle';
import type { Bet } from '@/lib/types';
import { GameLinkMarks } from './GameLinkMarks';

/** BT-183: "Angle · Both · why he liked it · BOARD" in a bet's detail, once per pick; nothing on a bet placed from no such pick. */
export function AngleLines({ bets }: { bets: Bet[] }) {
  return anglesOf(bets).map((a) => (
    <p key={a.pick} className="text-xs text-zinc-300 [overflow-wrap:anywhere]" data-testid="bet-angle">
      <span className="font-semibold text-zinc-500">Angle</span>
      {angleText(a) && ` · ${angleText(a)}`}
      {a.board && <GameLinkMarks links={[boardLinkMark(a.board)]} />}
    </p>
  ));
}
