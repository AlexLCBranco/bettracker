// BT-144: a day's bets as rows (src/betkit/Rows.tsx), what the kit draws unless asked for the cards.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BetCards } from '@/betkit/kit';
import { dayCards } from '@/lib/dayCards';
import { bet, dutchBets, leg } from './helpers';

const solo = bet({ betText: 'Nuggets ML', situation: 'live', noBrainer: true, label: 'against his old team' });
const dutch = dutchBets('d', [{ result: 'won', odds: 3 }, { result: 'lost', situation: 'pregame' }]);
const rollover = [
  bet({ rolloverId: 'r', betText: 'Blazers ML', result: 'won', banked: true, odds: 1.5, legs: [leg({ game: 'Blazers vs Kings' })] }),
  bet({ rolloverId: 'r', betText: 'Coward 4 4q pts', situation: 'live', createdAt: '2026-11-20T13:00:00.000Z', legs: [leg({ game: 'Suns vs Grizzlies' })] }),
];
const day = dayCards('2026-11-20', { bets: [solo, ...dutch, ...rollover] });
const html = renderToStaticMarkup(createElement(BetCards, { day }));
const rows = html.split('data-testid="bet-row"').slice(1);
const rowOf = (text: string, kind: string) => rows.find((r) => r.includes(text) && r.startsWith(` data-kind="${kind}"`))!;

describe('BT-144: the day as rows', () => {
  it('one row per bet, and one per piece under a dutch or a rollover', () => {
    expect(rows.map((r) => /data-kind="(\w+)"/.exec(r)![1]).sort()).toEqual(['bet', 'dutch', 'piece', 'piece', 'piece', 'piece', 'rollover']);
  });

  it('every row has the same least height and the same columns, in the same order', () => {
    const styles = [...html.matchAll(/style="(grid-template-columns[^"]*)"/g)].map((m) => m[1]);
    expect(styles).toHaveLength(rows.length);
    expect(new Set(styles).size).toBe(1);
    expect(styles[0]).toMatch(/min-height:44px/);
    for (const r of rows) expect([...r.matchAll(/data-col="(\w+)"/g)].map((m) => m[1])).toEqual(['when', 'bet', 'game', 'odds', 'stake', 'result']);
  });

  it('every row says LIVE or PRE; a rollover with both says both', () => {
    for (const r of rows) expect(r).toMatch(/>(LIVE|PRE)</);
    const tags = (r: string) => [...r.matchAll(/>(LIVE|PRE)</g)].map((m) => m[1]);
    expect(tags(rowOf('Nuggets ML', 'bet'))).toEqual(['LIVE']);
    expect(tags(rowOf('Blazers ML', 'rollover'))).toEqual(['PRE', 'LIVE']);
    expect(tags(rowOf('Coward 4 4q pts', 'piece'))).toEqual(['LIVE']);
  });

  it("a piece has its own game and result; the bet's marks stay on its row", () => {
    const second = rowOf('Coward 4 4q pts', 'piece');
    expect(second).toContain('Suns @ Grizzlies');
    expect(second).not.toContain('Blazers @ Kings');
    expect(second).toContain('Pending');
    expect(rowOf('Blazers ML', 'piece')).toContain('Won');
    expect(rowOf('Nuggets ML', 'bet')).toMatch(/No brainer.*against his old team/);
    expect(rowOf('Blazers ML', 'rollover')).toContain('Rollover');
  });

  it('nothing is cut with an ellipsis', () => {
    expect(html).not.toMatch(/truncate|text-ellipsis|line-clamp|…/);
  });

  it('an answer kept from before this version still draws', () => {
    const old = JSON.parse(JSON.stringify(day, (k, v) => (k === 'situation' ? undefined : v)));
    expect(renderToStaticMarkup(createElement(BetCards, { day: old }))).toContain('Nuggets ML');
  });

  it('look "cards" is the sheet "Copy cards" draws', () => {
    const cards = renderToStaticMarkup(createElement(BetCards, { day, look: 'cards' }));
    expect(cards).toContain('data-testid="card-sheet"');
    expect(cards).not.toContain('bet-row');
  });
});
