// BT-289: what the INJURY label can say more: who, when he left the game and a few words. Saved with the label, on the bet or
// on the dutch / rollover as a whole, and dropped with it. In no total: src/lib/labelTally.ts goes on counting the label once.

import { isInjuryLabel } from './injury';
import { typedClock } from './minutes';
import type { LabelInjury } from './types';

const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** The details as they are kept, null for none; reads the JSON of the database too. "left 2q 4:10" is kept as "Q2 4:10". */
export function cleanInjury(raw: unknown): LabelInjury | null {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const [who, typed, words] = [line(r.who, 60), line(r.left, 20).replace(/^left\s+(?:in\s+)?/i, ''), line(r.words, 80)];
  const left = typedClock(typed) ?? typed;
  if (!who && !left && !words) return null;
  return { ...(who ? { who } : {}), ...(left ? { left } : {}), ...(left && r.box === true ? { box: true as const } : {}), ...(words ? { words } : {}) };
}

/** The details a label has: only the injury label has any. */
export const injuryFor = (label: string | null | undefined, raw: unknown): LabelInjury | null => (isInjuryLabel(label ?? '') ? cleanInjury(raw) : null);
export const injuryJSON = (x: LabelInjury | null | undefined): string | null => {
  const clean = cleanInjury(x);
  return clean ? JSON.stringify(clean) : null;
};
export const sameInjury = (a: LabelInjury | null | undefined, b: LabelInjury | null | undefined) => injuryJSON(a) === injuryJSON(b);

/** Beside "Injury" on the chip: "left Q2 4:10"; '' without a time. */
export const chipDetail = (x: LabelInjury | null | undefined) => (x?.left ? `left ${x.left}` : '');

/** All of it, for the hover: "Kuminga · left Q2 4:10 (from the box score) · ankle". */
export const injuryWords = (x: LabelInjury | null | undefined) => (x ? [x.who, x.left && `left ${x.left}${x.box ? ' (from the box score)' : ''}`, x.words].filter(Boolean).join(' · ') : '');
