// BT-120: the "TV game" and "Special game" marks on a bet.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { nationalTv, slimSchedule, teamIndex } from '@/lib/boxScore';
import { betCards } from '@/lib/cards';
import { editDutchDraft, logDraft, newDutchDraft } from '@/lib/dutch';
import { editPatch, formFromBet, formToBet, newForm, nextForm } from '@/lib/form';
import { FOOTBALL_SPECIAL, footballBet, groupTags, NBA_SPECIAL, occasionTags, readSpecial, specialChoices, toggleTag } from '@/lib/occasion';
import { parseQuickAdd } from '@/lib/quickadd';
import { toCSV } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import type { BetInput } from '@/lib/types';
import { bet, leg } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'bettracker-occasion-'));
process.env.TURSO_DATABASE_URL = `file:${join(dir, 'o.db').replace(/\\/g, '/')}`;
const db = await import('@/lib/server/db');
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file open
  }
});

const valid = (over: Record<string, unknown>) => {
  const v = validateBet({ ...bet(), ...over });
  if (!v.ok) throw new Error(v.error);
  return v.value;
};

describe('reading the marks', () => {
  it('a missing mark is off; the special list is cleaned (blanks, repeats in any case, length)', () => {
    const old = valid({});
    expect(old.tvGame).toBe(false);
    expect(old.special).toBeNull();
    const v = valid({ tvGame: true, special: [' NBA Cup ', 'nba cup', '', 'Christmas   Day', 'x'.repeat(60)] });
    expect(v.tvGame).toBe(true);
    expect(v.special).toEqual(['NBA Cup', 'Christmas Day', 'x'.repeat(40)]);
    // ticked with nothing chosen is kept as ticked
    expect(valid({ special: [] }).special).toEqual([]);
    expect(readSpecial('["Derby"]')).toEqual(['Derby']);
    expect(readSpecial(null)).toBeNull();
    expect(readSpecial('not json')).toBeNull();
  });

  it('tags: "TV", then each occasion, or "Special" when none was chosen; a group shows each tag once', () => {
    expect(occasionTags({ tvGame: false, special: null })).toEqual([]);
    expect(occasionTags({ tvGame: true, special: ['Christmas Day', 'NBA Cup'] })).toEqual(['TV', 'Christmas Day', 'NBA Cup']);
    expect(occasionTags({ tvGame: false, special: [] })).toEqual(['Special']);
    expect(groupTags([{ tvGame: true, special: ['Rivalry'] }, { tvGame: true, special: ['rivalry', 'Final'] }])).toEqual(['TV', 'Rivalry', 'Final']);
  });

  it('ticking and unticking an occasion keeps the order', () => {
    expect(toggleTag(['A'], 'B')).toEqual(['A', 'B']);
    expect(toggleTag(['A', 'B'], 'a')).toEqual(['B']);
    expect(toggleTag(['A'], '  ')).toEqual(['A']);
  });
});

describe('the list "Special game" opens', () => {
  it('NBA and football start with their own occasions', () => {
    expect(specialChoices(false, [])).toEqual([...NBA_SPECIAL]);
    // BT-233
    expect(NBA_SPECIAL).toEqual(['Christmas Day', 'Opening night', 'NBA Cup', 'Against his old team', 'Against an old teammate', 'Trade between both teams', 'Rivalry', 'Holiday (other)']);
    expect(specialChoices(true, [])).toEqual([...FOOTBALL_SPECIAL]);
    expect(FOOTBALL_SPECIAL).toEqual(['Derby', 'Final', 'Against his old team', 'Holiday (other)']);
    expect(footballBet(['Football'])).toBe(true);
    expect(footballBet(['NBA', 'Football'])).toBe(false);
    expect(footballBet([''])).toBe(false);
  });

  it('remembers the own entries of earlier bets (newest first), never repeating a built-in one', () => {
    const bets = [
      { special: ['Back-to-back', 'NBA Cup'], createdAt: '2026-12-01T00:00:00Z' },
      { special: ['Revenge game'], createdAt: '2026-12-10T00:00:00Z' },
      { special: ['back-to-back'], createdAt: '2026-12-11T00:00:00Z' },
      { special: null, createdAt: '2026-12-12T00:00:00Z' },
    ];
    expect(specialChoices(false, bets)).toEqual([...NBA_SPECIAL, 'back-to-back', 'Revenge game']);
    // a ticked entry from elsewhere stays in the list so it can be unticked
    expect(specialChoices(true, [], ['Christmas Day'])).toEqual([...FOOTBALL_SPECIAL, 'Christmas Day']);
  });
});

describe('the TV box ticks itself from the NBA schedule', () => {
  const schedule = slimSchedule(JSON.parse(readFileSync('tests/fixtures/nba-schedule.json', 'utf8')));
  const teams = teamIndex(schedule.teams);
  it('a game on national TV gives its channels; others give nothing', () => {
    expect(schedule.games.find((g) => g[0] === '0022600007')?.[5]).toBe('ESPN');
    expect(nationalTv(schedule, teams, ['Nuggets @ Thunder'], '2026-10-22')).toBe('ESPN');
    // a late game is the next day in Brazil
    expect(nationalTv(schedule, teams, ['', 'Nuggets @ Thunder'], '2026-10-23')).toBe('ESPN');
    expect(nationalTv(schedule, teams, ['Cavaliers @ 76ers'], '2026-10-22')).toBe('');
    expect(nationalTv(schedule, teams, ['Lakers @ Celtics'], '2026-10-22')).toBe('');
  });
});

describe('the forms', () => {
  it('New bet / Edit bet carry both marks; unticking Special clears its occasions; "Save and add another" starts clean', () => {
    const b = bet({ tvGame: true, special: ['NBA Cup'] });
    const f = formFromBet(b);
    expect(f.tvGame).toBe(true);
    expect(f.special).toEqual(['NBA Cup']);
    const off = formToBet({ ...f, tvGame: false, special: null });
    if (!off.ok) throw new Error(off.error);
    expect(editPatch(b, off.value)).toMatchObject({ tvGame: false, special: null });
    const next = nextForm({ ...newForm({ book: '', sport: 'NBA', type: 'solo', situation: 'pregame' } as never), tvGame: true, special: ['Rivalry'] });
    expect(next.tvGame).toBe(false);
    expect(next.special).toBeNull();
  });

  it('quick add: "#tv" and "#special" tick the boxes and leave the bet text', () => {
    const p = parseQuickAdd('150 @2.10 lakers ml #tv #special');
    expect(p).toMatchObject({ ok: true, betText: 'lakers ml', tvGame: true, special: true });
    expect(parseQuickAdd('150 @2.10 lakers ml')).not.toHaveProperty('tvGame');
  });

  it('a dutch saves one set on all its bets, and Edit dutch reads it back', async () => {
    const d = { ...newDutchDraft([{ selection: 'A', odds: 3, stake: 10 }, { selection: 'B', odds: 3, stake: 10 }], { sport: 'NBA', situation: 'pregame' }, '2026-12-17'), tvGame: true, special: ['Christmas Day', 'Rivalry'] };
    let made: BetInput[] = [];
    const r = await logDraft(d, 'Bet365', 'dutch-1', async (inputs) => {
      made = inputs;
      return inputs.map((x, i) => ({ ...x, id: `b${i}`, createdAt: '', updatedAt: '', legs: x.legs.map((l, k) => ({ ...l, id: `l${k}` })) }));
    });
    expect(r.ok).toBe(true);
    expect(made.map((x) => [x.tvGame, x.special])).toEqual([[true, ['Christmas Day', 'Rivalry']], [true, ['Christmas Day', 'Rivalry']]]);
    const back = editDutchDraft(made.map((x, i) => ({ ...x, id: `b${i}`, createdAt: '', updatedAt: '', legs: x.legs.map((l, k) => ({ ...l, id: `l${k}` })) })));
    expect(back.tvGame).toBe(true);
    expect(back.special).toEqual(['Christmas Day', 'Rivalry']);
  });
});

describe('cards and export', () => {
  it('a card carries the tags (none: no field at all)', () => {
    const [with_, without] = betCards([{ kind: 'bet', bet: bet({ tvGame: true, special: ['NBA Cup'] }) }, { kind: 'bet', bet: bet() }]);
    expect(with_!.tags).toEqual(['TV', 'NBA Cup']);
    expect(without).not.toHaveProperty('tags');
  });
  it('the CSV has both columns', () => {
    const csv = toCSV([bet({ tvGame: true, special: ['Derby', 'Final'] })]);
    const [head, row] = csv.replace('﻿', '').split('\r\n');
    const cols = head!.split(',');
    const cells = row!.split(',');
    expect(cells[cols.indexOf('tv_game')]).toBe('1');
    expect(cells[cols.indexOf('special')]).toBe('Derby | Final');
  });
});

describe('the database', () => {
  it('saves, edits and clears both marks; an untouched bet stays off', async () => {
    const one = await db.createBet(valid({ tvGame: true, special: ['Christmas Day', 'Against an old teammate'], legs: [leg({ game: 'Nuggets @ Thunder' })] }));
    const two = await db.createBet(valid({}));
    const read = (await db.getBet(one.id))!;
    expect(read.tvGame).toBe(true);
    expect(read.special).toEqual(['Christmas Day', 'Against an old teammate']);
    const edited = await db.updateBet(read, valid({ ...read, special: ['NBA Cup'] }));
    expect(edited.special).toEqual(['NBA Cup']);
    expect(edited.tvGame).toBe(true);
    const ticked = await db.updateBet(edited, valid({ ...edited, special: [] }));
    expect(ticked.special).toEqual([]);
    const cleared = await db.updateBet(ticked, valid({ ...ticked, tvGame: false, special: null }));
    expect(cleared.tvGame).toBe(false);
    expect(cleared.special).toBeNull();
    const other = (await db.getBet(two.id))!;
    expect(other.tvGame).toBe(false);
    expect(other.special).toBeNull();
  });
});
