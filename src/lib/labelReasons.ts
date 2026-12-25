// BT-216: "UNDENIABLE BULLSHIT" and its reasons, and "Blowout". The reasons are saved with the label as a list (on the
// bet, or on the dutch / rollover as a whole), never read back out of a text, so Analytics counts them exactly.

import type { DutchNotes } from './dutchNotes';
import { BLOWOUT_LABEL, BULLSHIT_LABEL } from './labelStarters';
import { normalize } from './normalize';
import type { Bet } from './types';

/** The ready-made reasons, in the order of the box. `short`: as Analytics writes it. A new one is a line here. */
export const BULLSHIT_REASONS = [
  { text: 'Shockingly bad field goal percentage', short: 'bad field goal percentage' },
  { text: 'Foul trouble', short: 'foul trouble' },
  { text: 'Unexpected blowout', short: 'unexpected blowout' },
] as const;
export const UNEXPECTED_BLOWOUT = 'Unexpected blowout';

const letters = (label: string) => normalize(label).replace(/[^a-z]/g, '');
export const isBullshitLabel = (label: string) => letters(label) === letters(BULLSHIT_LABEL);
/** The label in its spellings, also one typed before it was ready-made ("blowout", "blow-out"). */
export const isBlowoutLabel = (label: string) => [letters(BLOWOUT_LABEL), 'blowouts'].includes(letters(label));

export const reasonKey = (reason: string) => normalize(reason.replace(/\s+/g, ' '));
const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 80) : '');

/** A list as it is stored: each reason one line and once (a ready-made one in its own spelling), 12 at most. Reads the JSON of the database too. */
export function cleanReasons(raw: unknown): string[] {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  const out = new Map<string, string>();
  for (const v of Array.isArray(list) ? list : []) {
    const text = clean(v);
    const key = reasonKey(text);
    if (key && !out.has(key)) out.set(key, BULLSHIT_REASONS.find((r) => reasonKey(r.text) === key)?.text ?? text);
  }
  return [...out.values()].slice(0, 12);
}

/** The reasons a label has: only UNDENIABLE BULLSHIT has any. */
export const reasonsFor = (label: string | null | undefined, reasons: unknown): string[] => (isBullshitLabel(label ?? '') ? cleanReasons(reasons) : []);

export const reasonsJSON = (reasons: string[] | null | undefined): string | null => (reasons?.length ? JSON.stringify(reasons) : null);
export const sameReasons = (a: string[] | null | undefined, b: string[] | null | undefined) => JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/** The ticks of the box: the ready-made ones, then the ones he typed before on any bet, dutch or rollover, then this one's own. */
export function reasonChoices(bets: Pick<Bet, 'label' | 'labelReasons'>[], notes: DutchNotes = {}, own: string[] = []): string[] {
  const out = new Map<string, string>(BULLSHIT_REASONS.map((r) => [reasonKey(r.text), r.text]));
  const add = (list: string[]) => {
    for (const r of list) if (!out.has(reasonKey(r))) out.set(reasonKey(r), r);
  };
  for (const b of bets) if (b.labelReasons?.length) add(reasonsFor(b.label, b.labelReasons));
  for (const n of Object.values(notes)) if (n.labelReasons?.length) add(reasonsFor(n.label, n.labelReasons));
  add(own);
  return [...out.values()];
}

/** What hovering the chip says: the reasons, then the free words. */
export const whyText = (label: string | null | undefined, reasons: unknown, why?: string | null): string => [reasonsFor(label, reasons).join(' · '), why?.trim() ?? ''].filter(Boolean).join(' · ');
