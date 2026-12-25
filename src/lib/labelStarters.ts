// BT-109: ready-made labels per sport and market, offered in the Label box before the owner has used them. One file,
// easy to add to: a list per sport and market kind, each label with its tone (losing ones red, winning ones green).
// Kept light (normalize only): the betkit's bundle reads the tones from here.

import { normalize } from './normalize';

export type StarterTone = 'positive' | 'negative' | 'neutral';

/** BT-110: offered on every sport and market, written in capitals exactly like this; red (the default tone). Picking it
 *  puts the cursor in its "why" box. */
export const COACHING_LABEL = 'OBJECTIVELY HORRIBLE COACHING DECISION';

/** BT-216: offered everywhere too, both red. The first opens a box of reasons (src/lib/labelReasons.ts); the second is
 *  the blowout he could kind of see coming (the unexpected kind is a reason of the first). */
export const BULLSHIT_LABEL = 'UNDENIABLE BULLSHIT';
export const BLOWOUT_LABEL = 'Blowout';

/** The labels offered on every sport and market, whatever else is. */
export const ALWAYS_LABELS = [COACHING_LABEL, BULLSHIT_LABEL, BLOWOUT_LABEL];

/** Starter labels per sport, moneyline only for now (other markets get only the labels already used there). */
const MONEYLINE: Record<'nba' | 'football', [string, StarterTone][]> = {
  nba: [
    ['buzzer beater', 'positive'],
    ['lost at the buzzer', 'negative'],
    ['lost in OT', 'negative'],
    ['won in OT', 'positive'],
    ['blew the lead', 'negative'],
    ['comeback', 'positive'],
  ],
  football: [
    ['lost in injury time', 'negative'],
    ['won in injury time', 'positive'],
    ['late equaliser', 'negative'],
    ['red card', 'negative'],
    ['penalty', 'negative'],
  ],
};

/** The sport as the starter lists know it: "NBA" / "Basketball" → nba, "Football" / "Soccer" → football. */
function sportKind(sport: string): keyof typeof MONEYLINE | '' {
  const s = normalize(sport);
  if (s === 'nba' || s === 'basketball') return 'nba';
  if (s === 'football' || s === 'soccer' || s === 'futebol') return 'football';
  return '';
}

/** A moneyline market: "ML" (how Analytics keys it: case and spacing do not matter), or spelled out. */
export const isMoneyline = (market: string) => ['ml', 'moneyline', 'money line'].includes(normalize(market).replace(/\s+/g, ' '));

/** The starter labels for a sport and market, in their order ([] when there is no list). */
export function starterLabels(sport: string, market: string): string[] {
  const kind = sportKind(sport);
  return kind && isMoneyline(market) ? MONEYLINE[kind].map(([l]) => l) : [];
}

const key = (label: string) => normalize(label.replace(/\s+/g, ' ').trim());

const DEFAULTS = new Map<string, StarterTone>(Object.values(MONEYLINE).flat().map(([l, t]) => [key(l), t] as const));

/** A label of any starter list: another sport's starter is never offered on this one. */
export const isStarterLabel = (label: string) => DEFAULTS.has(key(label));

/** A label's tone before the owner picks one: its starter tone, red for any other label. */
export const defaultToneOf = (label: string): StarterTone => DEFAULTS.get(key(label)) ?? 'negative';
