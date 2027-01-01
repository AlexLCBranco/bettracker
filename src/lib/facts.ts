// BT-256: what became known of a leg after its game, beside "What happened": one JSON column on the leg (`Leg.facts`).
// A leg sent with no `facts` keeps the ones it had while it is the same pick (`keepFacts`): most code that rebuilds a leg does
// not know them. `null` takes them off.

import { normalize } from './normalize';
import { readPart } from './part';
import type { Bet, HadFact, Leg, LegFacts, MinutesFact, ScoreFact } from './types';
import { toWolves } from './wolves';

const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 999;
/** Seconds played: a game with many overtimes too. */
const seconds = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 9999;

function minutesFact(v: unknown): Pick<LegFacts, 'min'> {
  const m = v as Partial<MinutesFact> | null | undefined;
  if (!m || typeof m !== 'object' || !count(m.game)) return {};
  return { min: { game: m.game, ...(count(m.in) ? { in: m.in } : {}), ...(count(m.after) ? { after: m.after } : {}), ...(m.est === true ? { est: true as const } : {}), ...(m.at === null || seconds(m.at) ? { at: m.at } : {}) } };
}

function hadFact(v: unknown): Pick<LegFacts, 'had'> {
  const h = v as Partial<HadFact> | null | undefined;
  if (!h || typeof h !== 'object' || !count(h.typed) || !count(h.box)) return {};
  return { had: { typed: h.typed, box: h.box, ...(Number.isInteger(h.at) && h.at! > 0 && h.at! < 20 ? { at: h.at } : {}), ...(h.kept === true ? { kept: true as const } : {}), ...(count(h.now) ? { now: h.now, ...(h.offer === true ? { offer: true as const } : {}) } : {}) } };
}

const scoreline = (v: unknown): v is string => typeof v === 'string' && /^\d{1,3}-\d{1,3}$/.test(v);
function scoreFact(v: unknown): Pick<LegFacts, 'score'> {
  const s = v as Partial<ScoreFact> | null | undefined;
  if (!s || typeof s !== 'object' || !scoreline(s.typed) || !scoreline(s.box)) return {};
  return { score: { typed: s.typed, box: s.box, ...(Number.isInteger(s.at) && s.at! > 0 && s.at! < 20 ? { at: s.at } : {}), ...(s.kept === true ? { kept: true as const } : {}) } };
}

/** Facts as sent or stored; undefined for none. */
export function readFacts(v: unknown): LegFacts | undefined {
  let raw = v;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Record<string, unknown>;
  const out: LegFacts = {
    ...(f.lead === true ? { lead: true as const } : {}),
    ...(Array.isArray(f.box) ? { box: f.box.filter((x): x is string => typeof x === 'string' && !!x).slice(0, 4).map((x) => x.slice(0, 160)) } : {}),
    ...(typeof f.says === 'string' && f.says ? { says: f.says.slice(0, 60) } : {}),
    ...(f.fixed === true ? { fixed: true as const } : {}),
    ...(count(f.kept) ? { kept: f.kept } : {}),
    ...(count(f.pot) ? { pot: f.pot } : {}),
    ...minutesFact(f.min),
    ...hadFact(f.had),
    ...scoreFact(f.score),
    ...(typeof f.wrong === 'string' ? { wrong: f.wrong.trim().slice(0, 200) } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}

/** Facts as a leg carries them: left out when there are none. */
export const factsMark = (f: LegFacts | null | undefined): { facts?: LegFacts } => {
  const facts = readFacts(f);
  return facts ? { facts } : {};
};
export const factsJSON = (f: LegFacts | null | undefined) => {
  const facts = readFacts(f);
  return facts ? JSON.stringify(facts) : null;
};

type Sent = Omit<Leg, 'id'>;
type Whole = Pick<Bet, 'type' | 'betText' | 'gameDate' | 'part' | 'had'>;
const words = (s: unknown) => normalize(typeof s === 'string' ? toWolves(s) : '');
/** A solo's own words, when they say more than its selection (BT-328: the text follows it by itself, which is no other pick). */
const ownWords = (l: Sent, b: Whole) => (words(b.betText) === words(l.selection) ? '' : words(b.betText));
/** What makes a leg the pick it is; a solo's part and count are its bet's. */
const pickKey = (l: Sent, b: Whole, had = true) => JSON.stringify([words(l.sport), words(l.game), words(l.market), words(l.selection), b.gameDate, ...(b.type === 'solo' ? [ownWords(l, b), readPart(b.part), had ? (b.had ?? null) : ''] : ['', readPart(l.part), had ? (l.had ?? null) : ''])]);

/** The legs of an edited bet with the facts they had, where the edit does not say and the pick is the same. */
export function keepFacts(before: Bet, after: Whole, legs: Sent[]): Sent[] {
  return legs.map((l, i) => {
    const was = before.legs[i];
    // BT-281: his minutes do not hang on what he had coming in; BT-342: nor does what he said of it
    const own = was?.facts && l && typeof l === 'object' && pickKey(l, after, false) === pickKey(was, before, false) ? factsMark({ min: was.facts.min, wrong: was.facts.wrong }).facts : undefined;
    const min = own ?? null;
    if (!was || !l || typeof l !== 'object') return l;
    // the bet's own words changed under a leg sent whole: what was known was of another pick
    if (l.facts !== undefined) return l.facts && was.facts && JSON.stringify(l.facts) === JSON.stringify(was.facts) && pickKey(l, after) !== pickKey(was, before) ? { ...l, facts: min } : l;
    return was.facts && pickKey(l, after) === pickKey(was, before) ? { ...l, facts: was.facts } : min ? { ...l, facts: min } : l;
  });
}

/** For an undo: the legs as they were, saying it where the change gave one facts it had none of. */
export const legsBack = <L extends Sent>(was: L[], given: Sent[] | undefined): L[] => was.map((l, i) => (!l.facts && given?.[i]?.facts ? { ...l, facts: null } : l));

/** The leg without the early lead that won it. */
export function withoutLead<L extends Sent>(l: L): L {
  const { facts, ...rest } = l;
  const { lead: _lead, ...left } = facts ?? {};
  void _lead;
  return { ...rest, ...factsMark(left) } as L;
}
