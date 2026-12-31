'use client';

// BT-353: how the picks of a form went, from the other bets on them that are settled (src/lib/formReads.ts), and the line that says so.
import { useMemo } from 'react';
import type { DutchDraft } from '@/lib/dutch';
import { draftKnown, filledBy, knownResults, knownText, type DraftKnown, type Known } from '@/lib/formReads';
import type { PickBet } from '@/lib/samePick';
import { useApp } from './AppProvider';

/** Leg by leg; empty for null. Missions' own bets are asked too: a pick is won wherever it was logged. */
export function useKnown(picks: PickBet | null): (Known | null)[] {
  const { allBets, nba, sameNames } = useApp();
  // as text: the form makes a new one at every key typed
  const asked = JSON.stringify(picks);
  return useMemo(() => {
    const of = JSON.parse(asked) as PickBet | null;
    return of ? knownResults([of], allBets, nba.teams, sameNames)[0]! : [];
  }, [asked, allBets, nba.teams, sameNames]);
}

export function useDraftKnown(d: DutchDraft): DraftKnown {
  const { allBets, nba, sameNames } = useApp();
  const asked = JSON.stringify(d);
  return useMemo(() => draftKnown(JSON.parse(asked) as DutchDraft, allBets, nba.teams, sameNames), [asked, allBets, nba.teams, sameNames]);
}

/** Under a Result box that was filled in. `typed`: the leg as typed. */
export function KnownLine({ typed, known }: { typed: Parameters<typeof filledBy>[0]; known: Known | null | undefined }) {
  const result = filledBy(typed, known);
  return (
    result && (
      <span className="block text-[11px] leading-4 text-sky-300" data-testid="known-result">
        {knownText(result)}
      </span>
    )
  );
}
