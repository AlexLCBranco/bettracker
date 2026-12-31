// The mission window's "What to do" and its other boxes fill each other in: `writeTask` says the boxes in words, `readTask`
// reads words into boxes. Fixed rules, never a guess: what is not clearly read is given back (`unread`) and its box left alone.
// `Draft` holds who said what: `hand` = the boxes he set himself, `typed` = the text he typed (null: it writes itself).

import { addDays, formatDate, parseDateInput, parseTimeInput, todayISO } from './dates';
import { COUNTS_LABEL, type Mission, type MissionCounts, type TargetKind } from './missions';
import { formatOdds, parseNumber } from './money';
import { normalize } from './normalize';
import { gameTeams, isFootball, tidyGame } from './tidy';
import type { BetType, Money, Situation } from './types';

export type EarnKind = Exclude<TargetKind, 'loss-back'>;

/** The form's boxes, as typed. */
export const boxesOf = (edit: Mission | undefined, today: string, book = '') => ({
  book: edit?.book ?? book,
  counts: edit?.counts ?? ('real' as MissionCounts),
  targetKind: edit && edit.targetKind !== 'loss-back' ? edit.targetKind : ('stake' as EarnKind),
  target: edit?.target ? String(edit.target) : '',
  // BT-305: no target: part of what he lost comes back when it ends
  lossBack: edit?.targetKind === 'loss-back',
  backPct: edit?.backPct != null ? String(edit.backPct) : '',
  upTo: edit?.backUpTo != null ? String(edit.backUpTo) : '',
  sport: edit?.sport ?? '',
  league: edit?.league ?? '',
  minOdds: edit?.minOdds != null ? String(edit.minOdds) : '',
  betType: edit?.betType ?? ('' as BetType | ''),
  noCashOut: edit?.noCashOut ?? false,
  minStake: edit?.minStake != null ? String(edit.minStake) : '',
  minLegs: edit?.minLegs != null ? String(edit.minLegs) : '',
  minLegOdds: edit?.minLegOdds != null ? String(edit.minLegOdds) : '',
  situation: edit?.situation ?? ('' as Situation | ''),
  market: edit?.market ?? '',
  game: edit?.game ?? '',
  gameDate: edit?.gameDate ? formatDate(edit.gameDate) : '',
  start: formatDate(edit?.startDate ?? today),
  end: formatDate(edit?.endDate ?? addDays(today, 7)),
  // BT-310: an hour on each, or the whole day
  startTime: edit?.startTime ?? '',
  endTime: edit?.endTime ?? '',
  reward: edit?.rewardAmount ? String(edit.rewardAmount) : '',
  // on an H$ mission "bonus" is hypothetical bonus (`paidWith`, BT-354)
  rewardMoney: edit?.hypoBonus ? 'bonus' : (edit?.rewardMoney ?? ('bonus' as Money)),
  // BT-311: a bonus for one game only. Once claimed it is in the bankroll that way: undo the claim to change it
  onlyGame: edit?.only?.game ?? '',
  onlyDate: edit?.only ? formatDate(edit.only.date) : '',
  onlySituation: edit?.only?.situation ?? ('' as Situation | ''),
});
export type Boxes = ReturnType<typeof boxesOf>;
export type Said = Partial<Boxes>;

/** BT-312: a hypothetical mission pays in H$, cash or bonus (a deposit has no bets, so never that). */
export const paysHypo = (f: Boxes) => f.counts === 'hypothetical' && (f.lossBack || f.targetKind !== 'deposit');

/** What the reward is paid in: an H$ mission's "Bonus" is hypothetical bonus, and it never pays R$. */
export const paidWith = (f: Boxes): { money: Money; hypoBonus: boolean } => (paysHypo(f) ? { money: 'hypothetical', hypoBonus: f.rewardMoney === 'bonus' } : { money: f.rewardMoney, hypoBonus: false });

const amount = (s: string) => {
  const n = parseNumber(s);
  return n == null || n <= 0 ? '' : Number.isInteger(n) ? String(n) : n.toFixed(2);
};
const odds = (s: string) => {
  const n = parseNumber(s);
  return n == null || n <= 1 ? '' : formatOdds(n);
};

const MAX = 200;

/** The boxes in words; '' until there is a target (or a % back). */
export function writeTask(f: Boxes): string {
  const n = amount(f.lossBack ? f.backPct : f.target);
  if (!n) return '';
  const { money, hypoBonus } = paidWith(f);
  const cashH = money === 'hypothetical' && paysHypo(f) && !hypoBonus;
  const reward = amount(f.reward);
  const forIt = !reward ? '' : money === 'real' ? ` for R$ ${reward} cash` : cashH ? ` for H$ ${reward}` : ` for a ${money === 'hypothetical' ? 'H$' : 'R$'} ${reward} bonus`;
  if (!f.lossBack && f.targetKind === 'deposit') return `deposit R$ ${n}${forIt}`;
  const where = [f.sport, f.league, f.market, f.game && (f.gameDate ? `${f.game} on ${f.gameDate}` : f.game)].map((x) => x.trim()).filter(Boolean);
  const stake = !f.lossBack && f.targetKind === 'stake';
  const conditions = [
    odds(f.minOdds) && `odds ${odds(f.minOdds)}+`,
    odds(f.minLegOdds) && `each selection ${odds(f.minLegOdds)}+`,
    amount(f.minStake) && `min stake ${f.counts === 'hypothetical' ? 'H$' : f.counts === 'bonus' ? 'B$' : 'R$'} ${amount(f.minStake)}`,
    amount(f.minLegs) && `${amount(f.minLegs)}+ selections`,
    f.situation && `${f.situation} only`,
    f.betType && `${f.betType === 'solo' ? 'solos' : 'combinations'} only`,
    f.noCashOut && 'no cash-outs',
    f.counts === 'both' ? 'with real or bonus money' : stake || f.counts === 'real' ? '' : `with ${f.counts} money`,
  ].filter(Boolean);
  const on = ` on ${[where.length ? where.join(', ') : 'any sport', ...conditions].join(', ')}`;
  if (f.lossBack) {
    const cap = amount(f.upTo);
    return `lose${on}, get ${n}% back in ${money === 'real' ? 'cash' : money === 'bonus' ? 'bonus' : hypoBonus ? 'H$ bonus' : 'H$'}${cap ? `, up to ${money === 'hypothetical' ? 'H$' : 'R$'} ${cap}` : ''}`.slice(0, MAX);
  }
  const bets = n === '1' ? 'bet' : 'bets';
  const what = {
    stake: `bet ${f.counts === 'hypothetical' ? 'H$' : f.counts === 'bonus' ? 'B$' : 'R$'} ${n}`,
    bets: `place ${n} ${bets}`,
    won: `win ${n} ${bets}`,
    streak: `bet ${n} days in a row`,
  }[f.targetKind as 'stake' | 'bets' | 'won' | 'streak'];
  return `${what}${on}${conditions.length && forIt ? ',' : ''}${forIt}`.slice(0, MAX);
}

/** The names he has used, to tell a sport from a league, a market or a game. */
export type Names = Record<'sport' | 'league' | 'market' | 'game', string[]>;
type NameField = keyof Names;
const SPORTS = ['NBA', 'Soccer', 'Football', 'Tennis', 'Basketball', 'NFL', 'Baseball', 'Hockey', 'Volleyball', 'MMA'];

export type NameIndex = Map<string, { field: NameField; value: string }>;
const nameKey = (text: string) => normalize(tidyGame(text)).replace(/\s+/g, ' ');
export function nameIndex(names: Names): NameIndex {
  const index: NameIndex = new Map();
  const add = (field: NameField, value: string, key = nameKey(value)) => void (key && !index.has(key) && index.set(key, { field, value }));
  for (const field of ['sport', 'league', 'market', 'game'] as const) for (const v of names[field]) add(field, v);
  // football is one sport, by the name he gives it
  const football = names.sport.find(isFootball);
  if (football) for (const k of ['football', 'soccer']) add('sport', football, k);
  for (const s of SPORTS) add('sport', s);
  return index;
}

const NUM = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d+)?)(?![\d%]|[.,]\d)`;
const SYM = String.raw`(?:([RBH])\$\s*)?`;
const DATE = String.raw`(\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?)`;
const HOUR = String.raw`(?:\s*(?:at\s+|,\s*|·\s*)?(\d{1,2}(?::\d{2}|h(?:\d{2})?)))?`;
const KIND = String.raw`(hypothetical|fake|bonus|real|cash)`;
const re = (s: string) => new RegExp(String.raw`(?<![\w-])(?:${s})(?!\w)`, 'i');
const RE = {
  any: new RegExp(String.raw`(?<![\w-])(?:any|every|all|no min(?:imum)?)\s+(?:the\s+)?(?:sports?|leagues?|markets?|games?|odds|stakes?|bet types?)(?!\w)`, 'gi'),
  either: re('live or pre-?game|pre-?game or live'),
  week: re('this week'),
  today: re('today'),
  end: re(String.raw`(?:until|till|by|to|ends?(?: on)?|due(?: on)?)\s+${DATE}${HOUR}`),
  start: re(String.raw`(?:from|starts?(?: on)?|starting(?: on)?)\s+${DATE}${HOUR}`),
  on: re(String.raw`on\s+${DATE}`),
  back: re(String.raw`(?:get\s+)?(\d+(?:[.,]\d+)?)\s*%\s*(?:of it\s+|cash\s*-?)?back(?:\s+in\s+(?:(H)\$\s*|a\s+)?${KIND}?(\s+bonus(?:es)?)?)?`),
  upTo: re(String.raw`(?:up to|max(?:imum)?)\s+${SYM}${NUM}`),
  minStake: re(String.raw`min(?:imum)?\s+stake\s+(?:of\s+)?${SYM}${NUM}|(?:at least\s+)?${SYM}${NUM}\s*(?:\+|or more)?\s*(?:a|per|each)\s+bet`),
  deposit: re(String.raw`deposit\s+${SYM}${NUM}`),
  won: re(String.raw`win\s+(\d+)\s+bets?|(\d+)\s+(?:winning bets?|bets? won|wins?)`),
  streak: re(String.raw`(?:bet\s+)?(?:for\s+)?(\d+)\s+(?:days?\s+(?:in a row|straight|running)|consecutive days?|straight days?)`),
  bets: re(String.raw`(?:(?:place|make|log|bet)\s+)?(\d+)\s+bets?`),
  stake: re(String.raw`(?:bet|stake|wager|roll\s*-?over|play)\s+(?:a total of\s+)?${SYM}${NUM}(?:\s*(?:in\s+)?${KIND}(?:\s+moneys?)?)?`),
  reward: re(String.raw`(?:for|to get|get|to win|win|to earn|earn|receive)\s+(?:an?\s+)?${SYM}${NUM}(?:\s*(?:in\s+)?${KIND})?(?:\s*(bonus(?:es)?|free\s*bets?|moneys?))?`),
  each: re(String.raw`each(?:\s+(?:selection|leg|pick))?\s+(?:at\s+)?(?:odds\s+)?(?:of\s+)?(\d+[.,]\d+)\s*(?:\+|or more|or higher)?`),
  odds: re(String.raw`(?:min(?:imum)?\s+)?(?:total\s+)?odds\s+(?:of\s+|is\s+|are\s+|at least\s+|from\s+)?(\d+(?:[.,]\d+)?)\s*(?:\+|or more|or higher)?|(\d+[.,]\d+)\s*\+?\s*odds`),
  legs: re(String.raw`(?:at least\s+)?(\d+)\s*(?:\+|or more)?\s*(?:selections|legs|picks)`),
  live: re(String.raw`(?:only\s+)?(?:live|in-?play)(?:\s+bets)?(?:\s+only)?`),
  pregame: re(String.raw`(?:only\s+)?pre-?(?:game|match)(?:\s+bets)?(?:\s+only)?`),
  solo: re(String.raw`(?:only\s+)?(?:solos?|singles?)(?:\s+bets)?(?:\s+only)?`),
  combination: re(String.raw`(?:only\s+)?(?:combinations?|combos?|parlays?|accumulators?)(?:\s+bets)?(?:\s+only)?`),
  cashOut: re(String.raw`no cash-?\s?outs?|cash-?\s?outs?\s+(?:don'?t|do not)\s+count`),
  both: re('with (?:real (?:or|and) bonus|bonus (?:or|and) real)(?: moneys?)?'),
  money: re(String.raw`(?:with\s+)?${KIND}\s+(?:moneys?|bets?)`),
};
/** Words that say nothing by themselves. */
const FILLER = new Set('bet bets on for a an the to get and with in at of only or more lose lost loss losses money bonus reward promo mission each selection'.split(' '));

const plainAmount = (s: string) => String(parseNumber(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replaceAll('.', '') : s));
const moneyOf = (sym?: string, word?: string): Money | undefined => {
  const w = word?.toLowerCase();
  if (sym?.toUpperCase() === 'H' || w === 'hypothetical' || w === 'fake') return 'hypothetical';
  if (sym?.toUpperCase() === 'B' || w === 'bonus') return 'bonus';
  return w === 'real' || w === 'cash' ? 'real' : undefined;
};

/** A text read into boxes. `unread`: the words that said nothing it knows. */
export function readTask(text: string, names: NameIndex, today: string = todayISO()): { said: Said; unread: string[] } {
  const said: Said = {};
  let left = text;
  const take = (r: RegExp) => {
    const m = r.exec(left);
    if (m) left = `${left.slice(0, m.index)} | ${left.slice(m.index + m[0].length)}`;
    return m;
  };
  // a day with no year is the nearest one: "until" is ahead, "from" is around today
  const day = (d: string, earliest: string) => {
    const iso = parseDateInput(d, today);
    if (!iso) return null;
    return iso < earliest && d.split(/[/.-]/).length === 2 ? parseDateInput(`${d}/${Number(today.slice(0, 4)) + 1}`, today) : iso;
  };
  left = left.replace(RE.any, ' | ');
  take(RE.either);
  let m = take(RE.end);
  if (m) {
    const iso = day(m[1]!, today);
    if (iso) said.end = formatDate(iso);
    if (m[2]) said.endTime = parseTimeInput(m[2]) ?? '';
  }
  if ((m = take(RE.start))) {
    const iso = day(m[1]!, addDays(today, -180));
    if (iso) said.start = formatDate(iso);
    if (m[2]) said.startTime = parseTimeInput(m[2]) ?? '';
  }
  const gameDay = take(RE.on);
  if (take(RE.week)) {
    const [y, mo, d] = today.split('-').map(Number) as [number, number, number];
    const monday = addDays(today, -((new Date(y, mo - 1, d, 12).getDay() + 6) % 7));
    said.start ??= formatDate(monday);
    said.end ??= formatDate(addDays(monday, 6));
  } else if (take(RE.today)) {
    said.start ??= formatDate(today);
    said.end ??= formatDate(today);
  }

  let paid: Money | undefined;
  // BT-354: "H$ 1000 bonus" is hypothetical bonus, "H$ 1000" is H$ cash
  const isBonus = (...words: (string | undefined)[]) => words.some((w) => /^\s*(bonus|free)/i.test(w ?? ''));
  let bonusSaid = false;
  if ((m = take(RE.back))) {
    said.lossBack = true;
    said.backPct = plainAmount(m[1]!);
    paid = moneyOf(m[2], m[3]);
    bonusSaid = isBonus(m[3], m[4]);
    if ((m = take(RE.upTo))) {
      said.upTo = plainAmount(m[2]!);
      paid ??= moneyOf(m[1]);
    }
  }
  if ((m = take(RE.minStake))) said.minStake = plainAmount(m[2] ?? m[4]!);
  if (take(RE.both)) said.counts = 'both';
  if (!said.lossBack) {
    const target = (kind: EarnKind, n: string) => {
      said.targetKind = kind;
      said.target = plainAmount(n);
    };
    if ((m = take(RE.deposit))) target('deposit', m[2]!);
    else if ((m = take(RE.won))) target('won', m[1] ?? m[2]!);
    else if ((m = take(RE.streak))) target('streak', m[1]!);
    else if ((m = take(RE.bets))) target('bets', m[1]!);
    else if ((m = take(RE.stake))) {
      target('stake', m[2]!);
      const money = moneyOf(m[1], m[3]) ?? (m[1] ? 'real' : undefined);
      if (money) said.counts ??= money;
    }
    if ((m = take(RE.reward))) {
      said.reward = plainAmount(m[2]!);
      paid = moneyOf(m[1], m[3]) ?? (m[4] && /^(bonus|free)/i.test(m[4]) ? 'bonus' : undefined);
      bonusSaid = isBonus(m[3], m[4]);
    }
  }
  if (paid) said.rewardMoney = paid;
  if ((m = take(RE.each))) said.minLegOdds = plainAmount(m[1]!);
  if ((m = take(RE.odds))) said.minOdds = String(parseNumber(m[1] ?? m[2]!));
  if ((m = take(RE.legs))) said.minLegs = m[1]!;
  if (take(RE.cashOut)) said.noCashOut = true;
  if ((m = take(RE.money))) {
    const money = moneyOf(undefined, m[1]);
    if (money) said.counts ??= money;
  }
  // an H$ reward is only paid by an H$ mission
  if (paid === 'hypothetical') said.counts ??= 'hypothetical';
  if (paid === 'hypothetical' && bonusSaid && said.counts === 'hypothetical') said.rewardMoney = 'bonus';

  const unread: string[] = [];
  const pieces = () => left.split(/[|,;·]/);
  // names first: "Live" or "Singles" may be part of one
  left = pieces()
    .map((piece) => {
      const words = piece.trim().split(/\s+/).filter(Boolean);
      const out: string[] = [];
      for (let i = 0; i < words.length; ) {
        let found = 0;
        for (let n = Math.min(10, words.length - i); n > 0 && !found; n--) {
          const hit = names.get(nameKey(words.slice(i, i + n).join(' ')));
          if (!hit || said[hit.field] || (n === 1 && FILLER.has(normalize(words[i]!)))) continue;
          said[hit.field] = hit.value;
          found = n;
        }
        if (found) out.push('|');
        else out.push(words[i]!);
        i += found || 1;
      }
      const rest = out.join(' ').replace(/^on\s+/i, '');
      // a game he never logged is still a game
      if (!said.game && !rest.includes('|') && gameTeams(rest).length === 2) {
        said.game = tidyGame(rest);
        return '';
      }
      return rest;
    })
    .join('|');
  if (take(RE.live)) said.situation = 'live';
  else if (take(RE.pregame)) said.situation = 'pregame';
  if (take(RE.solo)) said.betType = 'solo';
  else if (take(RE.combination)) said.betType = 'combination';
  if (gameDay) {
    const iso = said.game ? day(gameDay[1]!, today) : null;
    if (iso) said.gameDate = formatDate(iso);
    else unread.push(gameDay[0]);
  }
  for (const piece of pieces()) {
    const words = piece.trim().split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w));
    while (words.length && FILLER.has(normalize(words[0]!))) words.shift();
    while (words.length && FILLER.has(normalize(words.at(-1)!))) words.pop();
    if (words.length) unread.push(words.join(' ').replace(/^[^\p{L}\d]+|[^\p{L}\d+%]+$/gu, ''));
  }
  return { said, unread };
}

const LABEL: Record<keyof Boxes, string> = { book: 'Book', counts: 'Bets that count', targetKind: 'Target type', target: 'Target', lossBack: 'Loss-back', backPct: 'Back %', upTo: 'Up to', sport: 'Sport', league: 'League', minOdds: 'Minimum total odds', betType: 'Bet type', noCashOut: "Cash-outs don't count", minStake: 'Minimum stake', minLegs: 'Selections', minLegOdds: 'Each selection at odds', situation: 'Pregame or live', market: 'Market', game: 'Game', gameDate: 'Game date', start: 'Start', end: 'End', startTime: 'Opening hour', endTime: 'Due hour', reward: 'Reward', rewardMoney: 'Reward money', onlyGame: 'Only on', onlyDate: 'On the day', onlySituation: 'Live / pregame' };
const same = (a: unknown, b: unknown) => {
  if (typeof a !== 'string' || typeof b !== 'string') return a === b;
  const [x, y] = [parseNumber(a), parseNumber(b)];
  return x != null && y != null ? x === y : nameKey(a) === nameKey(b);
};
const keysOf = (x: Said) => Object.keys(x) as (keyof Boxes)[];
const without = (x: Said, drop: (k: keyof Boxes) => boolean): Said => Object.fromEntries(Object.entries(x).filter(([k]) => !drop(k as keyof Boxes)));

/** The mission window as it stands. */
export interface Draft {
  /** The boxes nobody filled in. */
  base: Boxes;
  hand: Said;
  /** null = it writes itself from the boxes. */
  typed: string | null;
  /** A saved mission: its empty boxes were left empty on purpose. */
  saved: boolean;
}
export type Read = (text: string) => { said: Said; unread: string[] };

const saidIn = (d: Draft, read: Read): Said => (d.typed == null ? {} : read(d.typed).said);
export const draftBoxes = (d: Draft, read: Read): Boxes => ({ ...d.base, ...saidIn(d, read), ...d.hand });
export const draftTask = (d: Draft, read: Read): string => d.typed ?? writeTask(draftBoxes(d, read));

export function newDraft(edit: Mission | undefined, today: string, book: string | undefined, read: Read): Draft {
  const base = boxesOf(undefined, today, book);
  if (!edit) return { base, hand: {}, typed: null, saved: false };
  const was = boxesOf(edit, today);
  const typed = edit.task.trim() === writeTask(was) ? null : edit.task;
  const plain = { ...base, ...(typed == null ? {} : read(typed).said) };
  return { base, hand: without(was, (k) => plain[k] === was[k]), typed, saved: true };
}

/** A box changed by hand. A text that is word for word what the boxes make goes on following them. */
export function withBox<K extends keyof Boxes>(d: Draft, k: K, v: Boxes[K], read: Read): Draft {
  const f = draftBoxes(d, read);
  if (f[k] === v) return d;
  if (d.typed != null && d.typed.trim() === writeTask(f)) return { ...d, typed: null, hand: { ...saidIn(d, read), ...d.hand, [k]: v } };
  return { ...d, hand: { ...d.hand, [k]: v } };
}

/** The text changed. A box set by hand wins over it, unless the text said the same as the box and was changed there. */
export function withText(d: Draft, text: string, read: Read): Draft {
  const before = read(draftTask(d, read)).said;
  const after = read(text).said;
  const hand = without(d.hand, (k) => after[k] !== undefined && ((!d.saved && d.hand[k] === '') || (before[k] !== undefined && same(before[k], d.hand[k]) && !same(after[k], before[k]))));
  return { ...d, hand, typed: text };
}

/** The text box was left empty: it writes itself again. */
export const leftText = (d: Draft): Draft => (d.typed != null && !d.typed.trim() ? { ...d, typed: null } : d);

/** The boxes the text speaks of but he set otherwise, by name. */
export function keptByHand(d: Draft, read: Read): string[] {
  const said = saidIn(d, read);
  return keysOf(said).filter((k) => d.hand[k] !== undefined && !same(said[k], d.hand[k])).map((k) => LABEL[k]);
}
/** What the text could not say to a box, less the names a box holds already. */
export function notRead(d: Draft, read: Read): string[] {
  if (d.typed == null) return [];
  const held = new Set(Object.values(d.hand).filter((v): v is string => typeof v === 'string' && !!v).map(nameKey));
  return read(d.typed).unread.filter((u) => !held.has(nameKey(u.replace(/^on\s+/i, ''))));
}
/** What the text filled in, in the boxes' own names. */
export function filledIn(d: Draft, read: Read): string[] {
  const f = draftBoxes(d, read);
  return keysOf(saidIn(d, read))
    .filter((k) => d.hand[k] === undefined && k !== 'targetKind' && k !== 'rewardMoney')
    .map((k) => (typeof f[k] === 'boolean' ? LABEL[k] : `${LABEL[k]} ${k === 'counts' ? COUNTS_LABEL[f.counts].toLowerCase().replace('h$', 'H$') : f[k]}`));
}

const KINDS: { kind: EarnKind | 'loss-back'; target: string }[] = [
  { kind: 'stake', target: '100' },
  { kind: 'bets', target: '5' },
  { kind: 'won', target: '3' },
  { kind: 'streak', target: '3' },
  { kind: 'deposit', target: '100' },
  { kind: 'loss-back', target: '' },
];
/** The phrasings offered: one per kind of mission, with what the boxes hold already, and example numbers where they are empty. */
export const phrasings = (f: Boxes): string[] =>
  KINDS.map(({ kind, target }) => {
    const lossBack = kind === 'loss-back';
    const mine = !lossBack && !f.lossBack && f.targetKind === kind && amount(f.target);
    return writeTask({ ...f, lossBack, ...(lossBack ? { backPct: amount(f.backPct) || '10', upTo: amount(f.upTo) || '50' } : { targetKind: kind, target: mine || target, reward: amount(f.reward) || '20' }) });
  });
/** Taking one of them: it speaks for every box it names. */
export function withPhrase(d: Draft, text: string, read: Read): Draft {
  const { said } = read(text);
  const kind = { lossBack: false, ...said };
  return { ...d, hand: { ...without(d.hand, (k) => k in kind) }, typed: text };
}

/** What can be added to a phrase. `today` gives "until" a day. */
export const addOns = (today: string = todayISO()): string[] => ['odds 1.50+', 'each selection 1.40+', 'min stake R$ 10', '3+ selections', 'live only', 'pregame only', 'no cash-outs', `until ${formatDate(addDays(today, 7)).slice(0, 5)}`];
/** Added at the end of a text of his own; one that writes itself has the box filled in instead. */
export function withAddOn(d: Draft, text: string, read: Read): Draft {
  const { said } = read(text);
  const task = draftTask(d, read).trim();
  if (d.typed == null || task === writeTask(draftBoxes(d, read)) || !task) return { ...d, typed: null, hand: { ...saidIn(d, read), ...d.hand, ...said } };
  return { ...withText(d, `${task}, ${text}`, read), hand: without(d.hand, (k) => k in said) };
}
