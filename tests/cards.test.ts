// BT-75: which bets become which cards, and what each card says.
import { describe, expect, it } from 'vitest';
import { betCards, cardColumns, copiedText, rowCard, sheetWidth, CARD_GAP, CARD_WIDTH } from '@/lib/cards';
import { groupRows } from '@/lib/dutch';
import { bet, leg } from './helpers';

const at = (n: number) => `2026-11-20T12:00:0${n}.000Z`;

describe('rows to cards', () => {
  it('a solo is one card; a dutch, a shot and a ladder are one card each with their bets inside', () => {
    const solo = bet({ betText: 'Lakers ML', createdAt: at(0) });
    const d1 = bet({ dutchId: 'd1', betText: 'Jokic 12+ ass', odds: 3, stake: 40, createdAt: at(1) });
    const d2 = bet({ dutchId: 'd1', betText: 'Murray 25+ pts', odds: 4, stake: 30, createdAt: at(2) });
    const s1 = bet({ rolloverId: 'r1', betText: 'Celtics ML', result: 'won', banked: true, odds: 1.5, stake: 50, createdAt: at(3) });
    const s2 = bet({ rolloverId: 'r1', betText: 'Knicks ML', odds: 1.4, stake: 75, createdAt: at(4) });
    const l1 = bet({ rolloverId: 'r2', betText: 'Rung one', result: 'won', ladder: { goalRungs: 3, goalAmount: null, taken: false }, createdAt: at(5) });
    const l2 = bet({ rolloverId: 'r2', betText: 'Rung two', ladder: { goalRungs: 3, goalAmount: null, taken: false }, stake: 200, createdAt: at(6) });
    const cards = betCards(groupRows([solo, d1, d2, s1, s2, l1, l2]));

    expect(cards.map((c) => [c.kind, c.title, c.lines.length])).toEqual([
      ['bet', 'Lakers ML', 0],
      ['dutch', 'Jokic 12+ ass / Murray 25+ pts', 2],
      ['rollover', 'Celtics ML + Knicks ML', 2],
      ['ladder', 'Ladder ×2', 2],
    ]);
    expect(cards.map((c) => c.key)).toEqual([`bet:${solo.id}`, 'dutch:d1', 'rollover:r1', 'rollover:r2']);
    // the dutch: stake added up, combined odds, a line per split
    expect(cards[1]).toMatchObject({ stake: 'R$ 70,00', odds: '1.71', pill: { label: 'Pending', tone: 'pending' } });
    expect(cards[1]!.lines.map((l) => [l.text, l.odds, l.stake])).toEqual([
      ['Jokic 12+ ass', '3.00', 'R$ 40,00'],
      ['Murray 25+ pts', '4.00', 'R$ 30,00'],
    ]);
    // the shot: only the first stake is money put in, its odds are the bets multiplied
    expect(cards[2]).toMatchObject({ stake: 'R$ 50,00', odds: '2.10' });
    expect(cards[2]!.lines.map((l) => l.pill.label)).toEqual(['Won', 'Pending']);
  });

  it('a card shows game, odds, stake, result, label, no brainer and the actual result', () => {
    const b = bet({ betText: 'jokic 12+ ass', odds: 1.9924, stake: 150, result: 'lost', label: 'lost by one', noBrainer: true, legs: [leg({ game: 'Nuggets vs Lakers', selection: 'Jokic 12+ ass', actual: ' 11 ' })] });
    expect(rowCard({ kind: 'bet', bet: b })).toMatchObject({
      game: 'Nuggets @ Lakers',
      odds: '1.9924',
      stake: 'R$ 150,00',
      money: 'real',
      pill: { label: 'Lost', tone: 'loss' },
      label: 'lost by one',
      noBrainer: true,
      actual: '11',
      lines: [],
    });
    const plain = rowCard({ kind: 'bet', bet: bet({ legs: [leg({ game: '' })] }) });
    expect(plain).toMatchObject({ game: '', label: '', noBrainer: false, actual: '' });
  });

  it('a combination lists its legs, each with its own result and actual', () => {
    const c = bet({ type: 'combination', betText: 'Jokic + Celtics', odds: 3.4, result: 'lost', legs: [leg({ selection: 'Jokic 12+ ass', odds: 1.8, result: 'lost', actual: '11' }), leg({ selection: 'Celtics ML', game: 'Celtics vs Knicks', odds: null, result: 'won' })] });
    const card = rowCard({ kind: 'bet', bet: c });
    expect(card.game).toBe('Lakers @ Celtics · Celtics @ Knicks');
    expect(card.actual).toBe('');
    expect(card.lines).toEqual([
      { text: 'Jokic 12+ ass', game: 'Lakers @ Celtics', situation: 'pregame', result: 'lost', odds: '1.80', stake: '', pill: { label: 'Lost', tone: 'loss' }, actual: '11' },
      { text: 'Celtics ML', game: 'Celtics @ Knicks', situation: 'pregame', result: 'won', odds: '', stake: '', pill: { label: 'Won', tone: 'win' }, actual: '' },
    ]);
    // inside a dutch, a combination split's actuals are one line
    const d = rowCard({ kind: 'dutch', dutchId: 'd', bets: [{ ...c, dutchId: 'd' }, bet({ dutchId: 'd' })] });
    expect(d.lines[0]!.actual).toBe('Jokic 12+ ass 11');
  });

  it('stakes are in units only when the view is on and every bet of the card has a unit size', () => {
    const u = bet({ stake: 150, unitSize: 100 });
    const none = bet({ stake: 150 });
    expect(rowCard({ kind: 'bet', bet: u }, { unitsView: true }).stake).toBe('1,5u');
    expect(rowCard({ kind: 'bet', bet: u }).stake).toBe('R$ 150,00');
    expect(rowCard({ kind: 'bet', bet: none }, { unitsView: true }).stake).toBe('R$ 150,00');
    const dutch = (bets: ReturnType<typeof bet>[]) => rowCard({ kind: 'dutch', dutchId: 'd', bets }, { unitsView: true });
    expect(dutch([bet({ dutchId: 'd', stake: 50, unitSize: 100 }), bet({ dutchId: 'd', stake: 25, unitSize: 50 })]).stake).toBe('1u');
    const mixed = dutch([bet({ dutchId: 'd', stake: 50, unitSize: 100 }), bet({ dutchId: 'd', stake: 25 })]);
    expect(mixed.stake).toBe('R$ 75,00');
    expect(mixed.lines.map((l) => l.stake)).toEqual(['0,5u', 'R$ 25,00']);
    expect(rowCard({ kind: 'bet', bet: bet({ money: 'hypothetical', stake: 20 }) }).stake).toBe('H$ 20,00');
  });

  it("a dutch's label is its own, else the one every split shares; its no brainer is any split's", () => {
    const bets = [bet({ dutchId: 'd', label: 'bad beat', noBrainer: true }), bet({ dutchId: 'd', label: 'bad beat' })];
    expect(rowCard({ kind: 'dutch', dutchId: 'd', bets })).toMatchObject({ label: 'bad beat', noBrainer: true });
    const own = { d: { dutchId: 'd', label: 'own label', preAnalysis: '', liveAnalysis: '', postAnalysis: '' } };
    expect(rowCard({ kind: 'dutch', dutchId: 'd', bets }, { dutchNotes: own }).label).toBe('own label');
  });

  it("a rollover's label is its own, else the one label its bets carry", () => {
    const bets = [bet({ rolloverId: 'ro-1', label: 'late scratch', result: 'won', banked: true }), bet({ rolloverId: 'ro-1', result: 'lost' })];
    expect(rowCard({ kind: 'rollover', rolloverId: 'ro-1', bets }).label).toBe('late scratch');
    const own = { 'ro-1': { dutchId: 'ro-1', label: 'injury', preAnalysis: '', liveAnalysis: '', postAnalysis: '' } };
    expect(rowCard({ kind: 'rollover', rolloverId: 'ro-1', bets }, { dutchNotes: own }).label).toBe('injury');
  });

  it('a settled dutch takes its pill from its net profit', () => {
    const won = [bet({ dutchId: 'd', result: 'won', odds: 3, stake: 50 }), bet({ dutchId: 'd', result: 'lost', stake: 50 })];
    expect(rowCard({ kind: 'dutch', dutchId: 'd', bets: won }).pill).toEqual({ label: 'Won', tone: 'win' });
  });
});

describe('the grid', () => {
  it('equal-width columns, four at most', () => {
    expect([0, 1, 2, 4, 5, 12].map(cardColumns)).toEqual([1, 1, 2, 4, 4, 4]);
    expect(sheetWidth(1)).toBe(CARD_WIDTH);
    expect(sheetWidth(2)).toBe(2 * CARD_WIDTH + CARD_GAP);
    expect(sheetWidth(9)).toBe(4 * CARD_WIDTH + 3 * CARD_GAP);
  });

  it('the note after a copy', () => {
    expect(copiedText(1)).toBe('Copied 1 card');
    expect(copiedText(3)).toBe('Copied 3 cards');
  });
});
