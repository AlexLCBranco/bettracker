// Export (JSON with everything, CSV of bets) and the checks an import file must pass. Shared by browser and server.
import { ownProfit } from './money';
import { unmarked } from './ladderMoney';
import { injuryWords } from './injuryInfo';
import type { Bet, BetInput, Leg, PlannedBet } from './types';
import { validateBet } from './validate';
import { validateEntry, type MoneyEntry } from './bankroll';
import { validateBatch, type PPBatch } from './pp';
import { readLowestBets, type LowestBets } from './ppSize';
import { readWinKeys } from './ladderReady';
import { readSeed, type LadderSeed } from './ladderSeed';
import { readPlannedBet } from './plannedBets';
import { readSkipped, type SkippedBet } from './skippedBets';
import { readWatched, type Watched } from './watched';
import { readDutchNote, type DutchNote } from './dutchNotes';
import { validateMission, type Mission } from './missions';
import { readDayNote, type DayNote } from './dayNotes';
import { overtimeOf } from './overtime';
import { validatePicture, type Picture } from './pictures';

export const EXPORT_FORMAT = 'bettracker-export';
export const EXPORT_FORMAT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  formatVersion: number;
  appVersion: string;
  exportedAt: string;
  bets: Bet[];
  /** BT-33: the bankroll's money entries (files from before BT-33 have none). */
  moneyEntries?: MoneyEntry[];
  /** BT-30: PP batches with their legs and tickets (files from before BT-30 have none). */
  ppBatches?: PPBatch[];
  /** BT-73: each dutch's own label and notes (files from before BT-73 have none). */
  dutchNotes?: DutchNote[];
  /** BT-76: missions (files from before BT-76 have none). */
  missions?: Mission[];
  /** BT-93: the day notes (files from before BT-93 have none). */
  dayNotes?: DayNote[];
  /** BT-111: the pictures in the bets' descriptions, each with its data URL (files from before BT-111 have none). */
  pictures?: Picture[];
  /** BT-133: the lowest bet of each book he set one for (files from before BT-133 have none). */
  lowestBets?: LowestBets;
  /** BT-138: the "Ladder ready" wins dismissed (files from before BT-138 have none: every win in them is an old one). */
  ladderDismissed?: string[];
  /** The ladders waiting for their first bet (files from before 0.178.0 have none). */
  ladderSeeds?: LadderSeed[];
  /** BT-142: the planned bets (files from before BT-142 have none). */
  plannedBets?: PlannedBet[];
  /** BT-146: the skipped bets (files from before BT-146 have none). */
  skippedBets?: SkippedBet[];
  /** BT-223: the games marked watched or not (files from before BT-223 have none). */
  watched?: Watched;
}

export function buildExport(bets: Bet[], appVersion: string, exportedAt = new Date().toISOString(), moneyEntries: MoneyEntry[] = [], ppBatches: PPBatch[] = [], dutchNotes: DutchNote[] = [], missions: Mission[] = [], dayNotes: DayNote[] = [], pictures: Picture[] = [], lowestBets: LowestBets = {}, ladderDismissed?: string[], ladderSeeds: LadderSeed[] = [], plannedBets: PlannedBet[] = [], skippedBets: SkippedBet[] = [], watched: Watched = {}): ExportFile {
  // BT-111: a bet's picture counts are read from its pictures, never imported
  const plain = unmarked(bets).map((b) => {
    const { pictures, ...rest } = b;
    void pictures;
    return rest;
  });
  return { format: EXPORT_FORMAT, formatVersion: EXPORT_FORMAT_VERSION, appVersion, exportedAt, bets: plain, moneyEntries, ppBatches, dutchNotes, missions, dayNotes, pictures, lowestBets, ...(ladderDismissed ? { ladderDismissed } : {}), ...(ladderSeeds.length ? { ladderSeeds } : {}), ...(plannedBets.length ? { plannedBets } : {}), ...(skippedBets.length ? { skippedBets } : {}), ...(Object.keys(watched).length ? { watched } : {}) };
}

/** A bet ready to insert as it was exported: same ids and timestamps. */
export interface ImportBet {
  id: string;
  createdAt: string;
  updatedAt: string;
  input: BetInput;
  legIds: (string | null)[];
}

export type ParsedImport = { ok: true; bets: ImportBet[]; entries: MoneyEntry[]; batches: PPBatch[]; dutchNotes: DutchNote[]; missions: Mission[]; dayNotes: DayNote[]; pictures: Picture[]; lowestBets: LowestBets; ladderDismissed: string[] | null; ladderSeeds: LadderSeed[]; plannedBets: PlannedBet[]; skippedBets: SkippedBet[]; watched: Watched } | { ok: false; error: string };

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const isTimestamp = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Checks a whole file; one bad bet rejects the file (nothing half-imported). */
export function parseImport(raw: unknown, now = new Date().toISOString()): ParsedImport {
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== EXPORT_FORMAT)
    return { ok: false, error: 'This is not a BetTracker export file' };
  const file = raw as { formatVersion?: unknown; bets?: unknown; moneyEntries?: unknown; ppBatches?: unknown; dutchNotes?: unknown; missions?: unknown; dayNotes?: unknown; pictures?: unknown; lowestBets?: unknown; ladderDismissed?: unknown; ladderSeeds?: unknown; plannedBets?: unknown; skippedBets?: unknown; watched?: unknown };
  if (typeof file.formatVersion !== 'number' || file.formatVersion > EXPORT_FORMAT_VERSION)
    return { ok: false, error: 'This export comes from a newer BetTracker version' };
  if (!Array.isArray(file.bets)) return { ok: false, error: 'The file has no bets list' };

  const out: ImportBet[] = [];
  const seen = new Set<string>();
  for (const [i, b] of file.bets.entries()) {
    const v = validateBet(b);
    if (!v.ok) return { ok: false, error: `Bet ${i + 1}: ${v.error}` };
    const r = b as Record<string, unknown>;
    const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : crypto.randomUUID();
    if (seen.has(id)) return { ok: false, error: `Bet ${i + 1}: the id ${id} appears twice` };
    seen.add(id);
    const rawLegs = Array.isArray(r.legs) ? (r.legs as Record<string, unknown>[]) : [];
    out.push({
      id,
      createdAt: isTimestamp(r.createdAt) ? r.createdAt : now,
      updatedAt: isTimestamp(r.updatedAt) ? r.updatedAt : now,
      input: v.value,
      legIds: v.value.legs.map((_, j) => {
        const lid = rawLegs[j]?.id;
        return typeof lid === 'string' && ID.test(lid) ? lid : null;
      }),
    });
  }
  const entries: MoneyEntry[] = [];
  const rawEntries = Array.isArray(file.moneyEntries) ? file.moneyEntries : [];
  for (const [i, e] of rawEntries.entries()) {
    const v = validateEntry(e);
    if (!v.ok) return { ok: false, error: `Money entry ${i + 1}: ${v.error}` };
    const r = e as Record<string, unknown>;
    const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : crypto.randomUUID();
    if (entries.some((x) => x.id === id)) return { ok: false, error: `Money entry ${i + 1}: the id ${id} appears twice` };
    entries.push({ ...v.value, id, createdAt: isTimestamp(r.createdAt) ? r.createdAt : now, updatedAt: isTimestamp(r.updatedAt) ? r.updatedAt : now });
  }
  const batches: PPBatch[] = [];
  for (const [i, b] of (Array.isArray(file.ppBatches) ? file.ppBatches : []).entries()) {
    const v = validateBatch(b);
    if (!v.ok) return { ok: false, error: `PP batch ${i + 1}: ${v.error}` };
    const r = b as Record<string, unknown>;
    const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : crypto.randomUUID();
    if (batches.some((x) => x.id === id)) return { ok: false, error: `PP batch ${i + 1}: the id ${id} appears twice` };
    batches.push({ ...v.value, id, createdAt: isTimestamp(r.createdAt) ? r.createdAt : now, updatedAt: isTimestamp(r.updatedAt) ? r.updatedAt : now });
  }
  const dutchNotes: DutchNote[] = [];
  for (const [i, n] of (Array.isArray(file.dutchNotes) ? file.dutchNotes : []).entries()) {
    const v = readDutchNote(n);
    if (!v) return { ok: false, error: `Dutch note ${i + 1}: it has no dutch id` };
    if (dutchNotes.some((x) => x.dutchId === v.dutchId)) return { ok: false, error: `Dutch note ${i + 1}: the dutch ${v.dutchId} appears twice` };
    dutchNotes.push(v);
  }
  const missions: Mission[] = [];
  for (const [i, m] of (Array.isArray(file.missions) ? file.missions : []).entries()) {
    const v = validateMission(m);
    if (!v.ok) return { ok: false, error: `Mission ${i + 1}: ${v.error}` };
    const r = m as Record<string, unknown>;
    const id = typeof r.id === 'string' && ID.test(r.id) ? r.id : crypto.randomUUID();
    if (missions.some((x) => x.id === id)) return { ok: false, error: `Mission ${i + 1}: the id ${id} appears twice` };
    missions.push({ ...v.value, id, createdAt: isTimestamp(r.createdAt) ? r.createdAt : now, updatedAt: isTimestamp(r.updatedAt) ? r.updatedAt : now });
  }
  // BT-93: the day notes (files from before BT-93 have none)
  const dayNotes: DayNote[] = [];
  for (const [i, n] of (Array.isArray(file.dayNotes) ? file.dayNotes : []).entries()) {
    const v = readDayNote(n);
    if (!v.ok) return { ok: false, error: `Day note ${i + 1}: ${v.error}` };
    if (dayNotes.some((x) => x.date === v.value.date)) return { ok: false, error: `Day note ${i + 1}: the day ${v.value.date} appears twice` };
    dayNotes.push(v.value);
  }
  // BT-111: the pictures (files from before BT-111 have none)
  const pictures: Picture[] = [];
  for (const [i, p] of (Array.isArray(file.pictures) ? file.pictures : []).entries()) {
    const v = validatePicture(p);
    if (!v.ok) return { ok: false, error: `Picture ${i + 1}: ${v.error}` };
    const id = v.value.id ?? crypto.randomUUID();
    if (pictures.some((x) => x.id === id)) return { ok: false, error: `Picture ${i + 1}: the id ${id} appears twice` };
    pictures.push({ ...v.value, id, createdAt: v.value.createdAt ?? now, position: v.value.position ?? 0 });
  }
  return { ok: true, bets: out, entries, batches, dutchNotes, missions, dayNotes, pictures, lowestBets: readLowestBets(file.lowestBets), ladderDismissed: Array.isArray(file.ladderDismissed) ? readWinKeys(file.ladderDismissed) : null, ladderSeeds: (Array.isArray(file.ladderSeeds) ? file.ladderSeeds : []).flatMap((x) => readSeed(x) ?? []), plannedBets: (Array.isArray(file.plannedBets) ? file.plannedBets : []).flatMap((x) => readPlannedBet(x) ?? []), skippedBets: (Array.isArray(file.skippedBets) ? file.skippedBets : []).flatMap((x) => readSkipped(x) ?? []), watched: readWatched(file.watched) };
}

const CSV_COLUMNS = [
  'placed_date', 'game_date', 'book', 'type', 'situation', 'sport', 'game', 'market', 'selection', 'bet_text',
  'stake', 'odds', 'result', 'cashout', 'profit', 'legs', 'pre_analysis', 'live_analysis', 'post_analysis', 'id', 'dutch_id', 'money', 'label', 'actual', 'rollover_id', 'banked', 'ladder', 'would_have', 'unit_size', 'no_brainer', 'label_link', 'part', 'time_left', 'overtime', 'label_why', 'tv_game', 'special', 'confidence', 'confidence_at', 'had', 'label_reasons', 'min_in', 'label_injury', 'league', 'spot',
] as const;

function cell(v: string | number | null): string {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const joinLegs = (legs: Leg[], k: 'sport' | 'game' | 'market' | 'selection' | 'actual') => legs.map((l) => l[k]).filter(Boolean).join(' | ');

/** One row per bet; combination legs joined with " | ". Dates YYYY-MM-DD, dot decimals, UTF-8 with BOM (Excel). */
export function toCSV(bets: Bet[]): string {
  const rows = bets.map((b) =>
    [
      b.placedDate, b.gameDate, b.book, b.type, b.situation,
      joinLegs(b.legs, 'sport'), joinLegs(b.legs, 'game'), joinLegs(b.legs, 'market'), joinLegs(b.legs, 'selection'), b.betText,
      b.stake, b.odds, b.result, b.cashout, b.result === 'pending' ? null : ownProfit(b), b.legs.length, b.preAnalysis, b.liveAnalysis, b.postAnalysis, b.id, b.dutchId, b.hypoBonus ? 'hypothetical bonus' : b.money, b.label, joinLegs(b.legs, 'actual'), b.rolloverId, b.banked ? 1 : 0, b.ladder ? JSON.stringify(b.ladder) : null, b.wouldHave, b.unitSize, b.noBrainer ? 1 : 0, b.labelLink ?? '', b.part ?? 'full', b.timeLeft ?? '', overtimeOf(b) ?? '', b.labelWhy ?? '', b.tvGame ? 1 : 0, (b.special ?? []).join(' | '), b.confidence ?? null, b.confidenceAt ?? null,
      // BT-207 (BT-337: a football leg's score): one per leg, in the legs' order
      b.legs.some((l) => l.had != null || l.scoreIn) ? b.legs.map((l) => l.scoreIn ?? l.had ?? '').join(' | ') : '',
      (b.labelReasons ?? []).join(' | '),
      b.legs.some((l) => l.minIn != null) ? b.legs.map((l) => l.minIn ?? '').join(' | ') : '',
      injuryWords(b.labelInjury),
      b.legs.some((l) => l.league) ? b.legs.map((l) => l.league ?? '').join(' | ') : '',
      b.legs.some((l) => l.spot) ? b.legs.map((l) => l.spot ?? '').join(' | ') : '',
    ].map(cell).join(','),
  );
  return '﻿' + [CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}
