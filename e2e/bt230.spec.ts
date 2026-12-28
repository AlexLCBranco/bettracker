// BT-230: each step of "The climb" says its rung's picks in its painted area (the game on hover, BT-280), and a click opens the rung in the Bets log.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const day = { placedDate: '2099-01-02', gameDate: '2099-01-02' };
const leg = (game: string, selection: string, sport = 'Basketball') => ({ sport, game, market: '', selection, odds: 2, result: 'pending' });

/** What is wrong with where the words stand: out of their step or the plot, cut, or over the amount of a step. */
const wrong = (page: Page) =>
  page.getByTestId('climb-plot').evaluate((plot) => {
    const p = plot.getBoundingClientRect();
    const out: string[] = [];
    for (const w of plot.querySelectorAll<HTMLElement>('[data-testid=climb-words]')) {
      const [r, s] = [w.getBoundingClientRect(), w.parentElement!.getBoundingClientRect()];
      const text = w.textContent!;
      if (r.left < s.left - 1 || r.right > s.right + 1 || w.scrollWidth > w.clientWidth) out.push(`wider than its step: ${text}`);
      if (r.top < p.top - 1 || r.bottom > p.bottom + 1) out.push(`out of the plot: ${text}`);
      // its own amount, or one of the step beside it that is wider than its step
      for (const a of plot.querySelectorAll('[data-over]')) {
        const o = a.getBoundingClientRect();
        if (r.top < o.bottom - 1 && r.bottom > o.top + 1 && r.left + 4 < o.right && r.right - 4 > o.left) out.push(`over ${a.textContent}: ${text}`);
      }
      if (text.includes('…')) out.push(`cut: ${text}`);
    }
    return out;
  });

for (const width of [1920, 1815]) {
  test(`BT-230: at ${width} the steps name their rung and open it @size`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height: 900 });
    const won = await createBet(request, { betText: `${tag} winner`, stake: 50, odds: 2, result: 'won' });
    const rolloverId = `ro-${tag}`;
    const on = { ...day, rolloverId, ladder: { goalRungs: null, goalAmount: 3000, taken: false, from: [won.id] } };
    const one = await createBet(request, { ...on, stake: 100, odds: 2, result: 'won', betText: `Wemby 30 pts ${tag}`, legs: [{ ...leg('Spurs vs Knicks', `Wemby 30 pts ${tag}`), result: 'won' }] });
    const splits: { id: string }[] = [];
    for (const [i, x] of ['30 pts', '10 ass'].entries()) splits.push(await createBet(request, { ...on, dutchId: `d-${tag}`, stake: 100, odds: 4, result: i ? 'lost' : 'won', betText: `Acuff ${x}`, legs: [{ ...leg('Kings vs Suns', `Acuff ${x}`), result: i ? 'lost' : 'won' }] }));
    const combo = await createBet(request, { ...on, type: 'combination', stake: 400, odds: 4, betText: 'Celtics ML + Flamengo to win and both teams to score', legs: [leg('Celtics vs Nets', 'Celtics ML'), leg('Flamengo vs Palmeiras', 'Flamengo to win and both teams to score', 'Football')] });
    const openClimb = async () => {
      await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${rolloverId}`)}`);
      await expect(page.getByTestId('ladder-climb')).toHaveAttribute('data-ladder', rolloverId);
    };
    await openClimb();
    const words = page.getByTestId('climb-words');
    await expect(words).toHaveCount(3);
    await expect(words.nth(0)).toContainText('Wemby 30 pts');
    await expect(words.nth(1)).toHaveText(/^Acuff 30 pts4\.00and\/orAcuff 10 ass4\.00Dutch odds2\.00$/);
    await expect(words.nth(2)).toContainText('Flamengo to win and both teams to score');
    // BT-280: the games are in the hover
    await expect(page.getByTestId('climb-step').nth(1).getByRole('button')).toHaveAttribute('title', /Spurs @ Knicks/);
    await expect(page.getByTestId('climb-step').nth(3).getByRole('button')).toHaveAttribute('title', /Celtics @ Nets · Flamengo x Palmeiras/);
    await expect(page.getByTestId('climb-name')).toBeHidden();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if (process.env.SHOT) await page.getByTestId('ladder-climb').screenshot({ path: `${process.env.SHOT}-${width}.png` });
    expect(await wrong(page)).toEqual([]);

    const step = (i: number) => page.getByTestId('climb-step').nth(i).getByRole('button');
    await expect(step(1)).toHaveCSS('cursor', 'pointer');
    const plain = await step(1).evaluate((e) => getComputedStyle(e).backgroundColor);
    await step(1).hover();
    await expect.poll(() => step(1).evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe(plain);
    // a plain rung, a dutch rung, a combination, the start
    for (const [i, id] of [[1, one.id], [2, splits[0]!.id], [3, combo.id], [0, won.id]] as const) {
      await openClimb();
      await step(i).click();
      const row = page.locator(`tr[data-key="bet:${id}"], tr[data-bet-id="${id}"]`).first();
      await expect(row).toHaveAttribute('data-selected', 'true');
      await expect(row).toBeInViewport();
      await expect(page.locator('tr[data-selected]')).not.toHaveCount(0);
    }
  });
}

test('BT-230: five rungs in the narrowest column, large amounts and long names @size', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1815, height: 900 });
  const picks = ['Gilgeous-Alexander 30 pts', 'Wembanyama 10 reb + 3 blk', 'Antetokounmpo double-double', 'Cunningham 8 ast', 'Timberwolves -4.5'];
  for (const [i, x] of picks.entries())
    await createBet(request, { ...day, rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: 20000, taken: false }, stake: 1234.56 * 1.6 ** i, odds: 1.6, betText: i ? x : `${x} ${tag}`, result: i < 4 ? 'won' : 'pending', legs: [{ ...leg('Timberwolves vs Trail Blazers', x), odds: 1.6, result: i < 4 ? 'won' : 'pending' }] });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  await expect(page.getByTestId('ladder-climb')).toHaveAttribute('data-ladder', `ro-${tag}`);
  await expect(page.getByTestId('climb-words').filter({ visible: true })).toHaveCount(5);
  await expect(page.getByTestId('climb-name')).toBeHidden();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (process.env.SHOT) await page.getByTestId('ladder-climb').screenshot({ path: `${process.env.SHOT}-five.png` });
  expect(await wrong(page)).toEqual([]);
});

test('BT-230: names no height has room for go in the line under the title', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1815, height: 900 });
  const long = `${tag} ${'a pick with a very long text '.repeat(40)}`.trim();
  await createBet(request, { ...day, rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false }, stake: 10, odds: 2, betText: `${tag} r1`, result: 'won' });
  for (const [i, odds] of [2, 2, 2].entries()) await createBet(request, { ...day, rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false }, stake: 20 * 2 ** i, odds, betText: long, result: i < 2 ? 'won' : 'pending' });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  await expect(page.getByTestId('climb-name')).toBeVisible();
  await expect(page.getByTestId('climb-words').filter({ visible: true })).toHaveCount(0);
});

test('BT-230: a ladder with no record of its start: that step opens nothing; more rungs than fit are named in one line', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const ladder = { goalRungs: null, goalAmount: null, taken: false };
  for (let i = 0; i < 6; i++) await createBet(request, { ...day, rolloverId: `ro-${tag}`, ladder, stake: 10 * 2 ** i, odds: 2, betText: `${tag} r${i + 1}`, result: i < 5 ? 'won' : 'pending' });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  await expect(page.getByTestId('ladder-climb')).toHaveAttribute('data-ladder', `ro-${tag}`);
  await expect(page.getByTestId('climb-step')).toHaveCount(7);
  await expect(page.getByTestId('climb-step').first().getByRole('button')).toHaveCount(0);
  await expect(page.getByTestId('climb-step').last().getByRole('button')).toHaveCount(1);
  await expect(page.getByTestId('climb-words')).toHaveCount(0);
  await expect(page.getByTestId('climb-name')).toBeVisible();
  await expect(page.getByTestId('climb-name')).toContainText('→');
});
