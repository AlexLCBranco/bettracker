// BT-347: a football match in the panel's list: each club's place, and its window before, this one and the next as squares.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-25'; // a Sunday
const T = [['Aston Villa', 'AVL'], ['Liverpool', 'LIV'], ['Leeds', 'LEE'], ['PSG', 'PSG'], ['Bristol Rovers', 'BRR'], ['Oldham', 'OLD']];
const teams = Object.fromEntries(T.map(([name, abbr], i) => [String(i), { name, short: name, abbr }]));
const m = (id: string, t: string, h: number, a: number, c: string, more = {}) => ({ id, t, h: String(h), a: String(a), c, st: 'pre', ...more });
const snapshot = {
  teams,
  comps: { 'eng.1': { name: 'Premier League', code: 'PL', kind: 'league' }, 'uefa.champions': { name: 'Champions League', code: 'UCL', kind: 'continental' }, 'eng.fa': { name: 'FA Cup', code: 'FAC', kind: 'cup' } },
  clubs: ['0', '1', '2', '3'].map((id) => ({ id })),
  tables: { 'eng.1': [{ rows: [['1', 1], ['0', 4], ['2', 12]].map(([team, rank]) => ({ team, rank, p: 8 })) }] },
  matches: [
    m('s', '2026-08-15T14:00Z', 0, 1, 'eng.1', { st: 'post', hs: 1, as: 1 }),
    m('b', '2026-10-21T19:00Z', 3, 0, 'uefa.champions', { st: 'post', hs: 1, as: 2, r: 'League Phase' }),
    m('n', `${DAY}T16:30Z`, 0, 1, 'eng.1'),
    m('o', `${DAY}T18:00Z`, 4, 5, 'eng.fa'),
    m('c', '2026-10-28T20:00Z', 0, 2, 'eng.1'),
    m('e', '2027-05-22T14:00Z', 1, 0, 'eng.1'),
  ],
};
const grey = 'rgb(139, 147, 163)';

test.beforeEach(async ({ page }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/football/data/snapshot.json', (r) => r.fulfill({ json: snapshot }));
  await page.context().route(/duckduckgo/, (r) => r.fulfill({ body: 'ok' }));
  await page.clock.setFixedTime(new Date(`${DAY}T10:00:00-03:00`));
});

for (const width of [1815, 1920])
  test(`BT-347: places, three squares a club with their borders and the result, at ${width}`, async ({ page, request, tag }) => {
    await page.addInitScript(() => localStorage.setItem('fk:picks:v1', '["n","o"]'));
    await page.setViewportSize({ width, height: 870 });
    await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'Football', game: 'Aston Villa x Liverpool', selection: `${tag} villa`, odds: 2 }] });
    await page.goto('/');
    const game = page.locator('li').filter({ has: page.locator('[data-game="aston villa vs liverpool"]') });
    const [villa, liverpool] = [game.getByTestId('club-squares').nth(0), game.getByTestId('club-squares').nth(1)];
    await expect(game.getByTestId('rail-place')).toHaveText(['4th', '1st']);
    await expect(villa.getByTestId('club-square')).toHaveText(['@PSG', 'PL', 'LEE']);
    await expect(liverpool.getByTestId('club-square')).toHaveText(['', 'PL', '']);
    if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-347-${width}.png` });
    const looks = (of: typeof villa) => of.getByTestId('club-square').evaluateAll((els) => els.map((e) => [getComputedStyle(e).borderTopColor, getComputedStyle(e).borderTopStyle, e.getAttribute('data-result'), e.tagName]));
    expect(await looks(villa)).toEqual([['rgb(244, 244, 244)', 'solid', 'won', 'A'], [grey, 'solid', null, 'A'], [grey, 'solid', null, 'A']]);
    expect((await looks(liverpool)).map((x) => [x[1], x[3]])).toEqual([['dashed', 'SPAN'], ['solid', 'A'], ['dashed', 'SPAN']]);
    // "x" gave its place to the competition; the names in full where there is room, else the three letters
    await expect(game.getByTestId('rail-team')).toHaveText(width > 1815 ? [/^\s*Aston Villa4th$/, /^\s*Liverpool1st$/] : [/^\s*AVL4th$/, /^\s*LIV1st$/]);
    // no text runs out of its square, the squares are in columns, on their club's line and clear of its name
    const texts = await game.getByTestId('club-square').evaluateAll((els) => els.map((e) => e.scrollWidth - e.clientWidth));
    expect(Math.max(...texts)).toBeLessThanOrEqual(0);
    const xs = (of: typeof villa) => of.getByTestId('club-square').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x));
    expect(await xs(villa)).toEqual(await xs(liverpool));
    const [line, square] = [(await game.getByTestId('rail-team').first().boundingBox())!, (await villa.boundingBox())!];
    expect(square.y).toBeCloseTo(line.y, 0);
    expect(square.x).toBeGreaterThanOrEqual(line.x + line.width);
    expect(square.x + square.width).toBeLessThan((await game.getByTestId('rail-game-bets').boundingBox())!.x);
    // clubs with nothing known stay as they were, and every game is one height
    const other = page.locator('li').filter({ has: page.locator('[data-game="bristol rovers vs oldham"]') });
    await expect(other.getByTestId('rail-team')).toHaveText([/^\s*Bristol Rovers$/, /^\s*x\s*Oldham$/]);
    await expect(other.locator('[data-testid=club-square], [data-testid=rail-place]')).toHaveCount(0);
    expect(new Set(await page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))).toEqual(new Set([48]));

    const popup = page.getByTestId('mark-popup');
    await villa.getByTestId('club-square').first().hover();
    await expect(popup.locator('p')).toHaveText(['Champions League · League phase', 'PSG 1–2 Aston Villa', 'Wed 21 Oct · 16:00']);
    await liverpool.getByTestId('club-square').first().hover();
    await expect(popup.locator('p')).toHaveText(['No match: midweek, Tue 20 Oct to Thu 22 Oct']);
    await expect(villa.getByTestId('club-square').first()).toHaveAttribute('href', /sofascore\.com\+PSG\+Aston\+Villa\+Oct\+21\+2026/);
    const [tab] = await Promise.all([page.waitForEvent('popup'), villa.getByTestId('club-square').first().click()]);
    await tab.close();
    await expect(page.getByTestId('game-filter')).toHaveCount(0);
  });

test('BT-347: a bet’s match that is not starred has them too, typed the other way round', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 870 });
  await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'Football', game: 'Liverpool x Aston Villa', selection: `${tag} villa`, odds: 2 }] });
  await page.goto('/');
  await expect(page.getByTestId('rail-place')).toHaveText(['1st', '4th']);
  await expect(page.getByTestId('club-squares').nth(1).getByTestId('club-square')).toHaveText(['@PSG', 'PL', 'LEE']);
});
