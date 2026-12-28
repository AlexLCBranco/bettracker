// BT-73: what belongs to a dutch as a whole, kept apart from its splits: one label and Pre / Live / Post notes.
// Stored by dutch id (table dutch_notes). A split keeps its own label and notes on its bet.

import { sharedLabel } from './actuals';
import { normalize } from './autocomplete';
import { notesOf, type Texts } from './descriptions';
import { cleanLink } from './labelLink';
import { cleanReasons, reasonsFor } from './labelReasons';
import { cleanInjury } from './injuryInfo';
import type { Bet, LabelInjury } from './types';

export interface DutchNote extends Texts {
  dutchId: string;
  /**
   * The dutch's own label. null = never set on the dutch: a dutch labelled before BT-73 has its label on every
   * split, and that shared label still reads as the dutch's (nothing is rewritten until the label is edited).
   */
  label: string | null;
  /** BT-84: a name typed for the dutch; null = the one written from its splits (`dutchName`, src/lib/dutchName.ts). */
  name?: string | null;
  /** BT-85: the type set by hand; null = the one its splits give (`dutchType`, src/lib/dutchName.ts). */
  type?: DutchType | null;
  /** BT-86: the link its own label carries; null = none. */
  labelLink?: string | null;
  /** BT-216: the reasons ticked under its own label; null = none. */
  labelReasons?: string[] | null;
  /** BT-289: who got hurt and when he left, under its own INJURY label; null = nothing said. */
  labelInjury?: LabelInjury | null;
}

/** BT-85: every split about the same player, or anything else. Only these two (the owner's words). */
export const DUTCH_TYPES = ['single', 'multi'] as const;
export type DutchType = (typeof DUTCH_TYPES)[number];
export const DUTCH_TYPE_LABEL: Record<DutchType, string> = { single: 'Single player', multi: 'Multi player' };
export const isDutchType = (v: unknown): v is DutchType => (DUTCH_TYPES as readonly unknown[]).includes(v);

export type DutchNotes = Record<string, DutchNote>;
export type DutchNotePatch = Partial<Omit<DutchNote, 'dutchId'>>;

export const emptyDutchNote = (dutchId: string): DutchNote => ({ dutchId, label: null, name: null, type: null, labelLink: null, labelReasons: null, labelInjury: null, preAnalysis: '', liveAnalysis: '', postAnalysis: '' });

/** The label shown on the dutch row: its own, else (never set) the one every split shares. */
export const dutchLabel = (note: DutchNote | undefined, bets: Bet[]): string => note?.label ?? sharedLabel(bets);

/** BT-86: the link the dutch's (or rollover's) own label carries; '' = none. */
export const groupLink = (note: DutchNote | undefined): string => note?.labelLink ?? '';

/** BT-216: the reasons as a note keeps them: null when there are none, or the label has none. */
export const noteReasons = (label: string | null | undefined, reasons: string[] | null | undefined): string[] | null => {
  const list = reasonsFor(label, reasons);
  return list.length ? list : null;
};

/** The dutch's own three notes ('' each when it has none). */
export const dutchTexts = (note: DutchNote | undefined): Texts => notesOf(note ?? {});

/**
 * Saving a label typed on the dutch row: it goes on the dutch. `clear`: the splits whose label was only the dutch's
 * old shared label (a dutch labelled before BT-73), which moves up to the dutch so it does not show again on every
 * split. Splits with a label of their own are left alone. null = nothing changed.
 */
export function planDutchLabel(note: DutchNote | undefined, bets: Bet[], typed: string): { label: string; clear: string[] } | null {
  const label = cleanLabel(typed);
  const was = dutchLabel(note, bets);
  if (label === was.trim()) return null;
  const legacy = note?.label == null ? sharedLabel(bets) : '';
  return { label, clear: legacy ? bets.filter((b) => normalize(b.label) === normalize(legacy)).map((b) => b.id) : [] };
}

/**
 * A rollover (or ladder) keeps its own label and notes in the same store, by its rollover id ("ro-…", never a dutch
 * id). Its label is only what was typed on its row: the bets under it keep theirs, and are never rewritten.
 */
export const rolloverLabel = (note: DutchNote | undefined): string => note?.label ?? '';

/** Saving a label typed on the rollover row: it goes on the rollover, no bet is touched. null = nothing changed. */
export function planRolloverLabel(note: DutchNote | undefined, typed: string): { label: string; clear: string[] } | null {
  const label = cleanLabel(typed);
  return label === rolloverLabel(note).trim() ? null : { label, clear: [] };
}

const cleanLabel = (v: unknown) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, 60);
/** A typed dutch name: one line, at most 200 characters; empty = back to the automatic name (null). */
const cleanName = (v: unknown) => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, 200) || null;
const cleanText = (v: unknown) => (typeof v === 'string' ? v : '').trim().slice(0, 20_000);
const ID = /^[A-Za-z0-9_-]{1,100}$/;

/** Checks a patch from the browser: only the fields it names are changed. */
export function readDutchPatch(raw: unknown): { ok: true; dutchId: string; patch: DutchNotePatch } | { ok: false; error: string } {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object' || typeof r.dutchId !== 'string' || !ID.test(r.dutchId)) return { ok: false, error: 'Body must be { dutchId, label?, name?, type?, preAnalysis?, liveAnalysis?, postAnalysis? }' };
  const patch: DutchNotePatch = {};
  if ('label' in r) patch.label = r.label == null ? null : cleanLabel(r.label);
  if ('name' in r) patch.name = cleanName(r.name);
  if ('type' in r) patch.type = isDutchType(r.type) ? r.type : null;
  if ('labelLink' in r) patch.labelLink = cleanLink(r.labelLink) || null;
  if ('labelReasons' in r) {
    const list = cleanReasons(r.labelReasons);
    patch.labelReasons = list.length ? list : null;
  }
  if ('labelInjury' in r) patch.labelInjury = cleanInjury(r.labelInjury);
  for (const k of ['preAnalysis', 'liveAnalysis', 'postAnalysis'] as const) if (k in r) patch[k] = cleanText(r[k]);
  return { ok: true, dutchId: r.dutchId, patch };
}

/** A whole note from an export file; null when it is not one. */
export function readDutchNote(raw: unknown): DutchNote | null {
  const p = readDutchPatch(raw);
  if (!p.ok) return null;
  return { ...emptyDutchNote(p.dutchId), ...p.patch };
}

export const applyDutchPatch = (note: DutchNote | undefined, dutchId: string, patch: DutchNotePatch): DutchNote => ({ ...(note ?? emptyDutchNote(dutchId)), ...patch });

/** The fields a patch changes, as they were before it (undo). */
export function revertDutchPatch(note: DutchNote | undefined, dutchId: string, patch: DutchNotePatch): DutchNotePatch {
  const was = note ?? emptyDutchNote(dutchId);
  return Object.fromEntries((Object.keys(patch) as (keyof DutchNotePatch)[]).map((k) => [k, was[k]])) as DutchNotePatch;
}

export const toDutchNotes = (list: DutchNote[]): DutchNotes => Object.fromEntries(list.map((n) => [n.dutchId, n]));
