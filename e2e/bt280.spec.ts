// BT-280: on the climb a rung's odds are there once, a combination is a box ending in "Combined", a dutch lines with "and/or".
import type { Locator } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const none = { goalRungs: null, goalAmount: null, taken: false };
const leg = (selection: string, odds: number, result = 'won') => ({ sport: 'Basketball', game: 'Spurs vs Knicks', market: '', selection, odds, result });
const sizeOf = (l: Locator) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));

test('BT-280: a solo, a dutch and a combination are drawn apart, centred, with their odds once', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const on = { placedDate: '2099-01-02', gameDate: '2099-01-02', rolloverId: `ro-${tag}`, ladder: none };
  await createBet(request, { ...on, stake: 100, odds: 1.8, result: 'won', betText: 'Wemby 30 pts', legs: [leg('Wemby 30 pts', 1.8)] });
  for (const [i, x] of ['30 pts', '10 ast'].entries()) await createBet(request, { ...on, dutchId: `d-${tag}`, stake: 90, odds: 3.1, result: i ? 'lost' : 'won', betText: `Acuff ${x}`, legs: [leg(`Acuff ${x}`, 3.1, i ? 'lost' : 'won')] });
  await createBet(request, { ...on, type: 'combination', stake: 279, odds: 1.95, betText: 'three', legs: [leg('Celtics ML', 1.2, 'won'), leg('Heat ML', 1.3, 'pending'), leg('Bulls +8.5', 1.4, 'pending')] });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const climb = page.getByTestId('ladder-climb');
  await expect(climb).toHaveAttribute('data-ladder', `ro-${tag}`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const words = climb.getByTestId('climb-words');
  await expect(words.nth(0)).toHaveText('Wemby 30 pts1.80');
  await expect(words.nth(1)).toHaveText('Acuff 30 pts3.10and/orAcuff 10 ast3.10Dutch odds1.55');
  await expect(words.nth(2)).toHaveText('Celtics ML1.20Heat ML1.30Bulls +8.51.40Combined1.95');
  if (process.env.SHOT) await climb.screenshot({ path: `${process.env.SHOT}-280.png` });
  const border = (i: number) => words.nth(i).getByTestId('rung-drawing').evaluate((e) => getComputedStyle(e).borderTopWidth);
  expect([await border(0), await border(1), await border(2)]).toEqual(['0px', '0px', '1px']);
  // one size, bigger than it was; each drawing in the middle of its step
  const sizes = await Promise.all([0, 1, 2].map((i) => sizeOf(words.nth(i))));
  expect(new Set(sizes).size).toBe(1);
  expect(sizes[0]).toBeGreaterThan(11);
  for (const i of [0, 1, 2])
    expect(await words.nth(i).evaluate((w) => {
      const r = document.createRange();
      r.selectNodeContents(w.dataset.testid === 'climb-words' && w.querySelector('[data-kind=solo]') ? w.querySelector('[data-kind=solo]')! : w);
      const [a, s] = [r.getBoundingClientRect(), w.parentElement!.getBoundingClientRect()];
      return Math.abs((a.left + a.right) / 2 - (s.left + s.right) / 2);
    })).toBeLessThan(4);
  // the game is in the hover; no odds under the rungs' names
  await expect(words.nth(0)).not.toContainText('Spurs');
  await expect(climb.getByTestId('climb-step').nth(1).getByRole('button')).toHaveAttribute('title', /Spurs @ Knicks/);
  await expect(climb.getByText('Rung 3', { exact: true })).toHaveCount(1);

  // legs typed next to the rung being played are in its box
  await page.getByLabel('New leg', { exact: true }).fill('Kings ML');
  await page.getByLabel('New leg odds').fill('2');
  await expect(words.nth(2)).toHaveText('Celtics ML1.20Heat ML1.30Bulls +8.51.40Kings ML2.00Combined3.90');
});

test('BT-280: the rung being typed is drawn as it is typed', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await createBet(request, { rolloverId: `ro-${tag}`, ladder: none, stake: 100, odds: 2, result: 'won', betText: `${tag} one` });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const form = page.getByTestId('rung-form');
  const next = page.locator('[data-testid=climb-step][data-kind=next]').getByTestId('climb-words');
  await form.getByLabel('Leg 1 selection').fill('Heat ML');
  await form.getByLabel('Leg 1 odds').fill('1.5');
  await expect(next).toHaveText('Heat ML1.50');
  await form.getByLabel('Leg 2 selection').fill('Bulls ML');
  await form.getByLabel('Leg 2 odds').fill('2');
  await expect(next).toHaveText('Heat ML1.50Bulls ML2.00Combined3.00');
  if (process.env.SHOT) await page.getByTestId('ladder-climb').screenshot({ path: `${process.env.SHOT}-280-typed.png` });
});

test('BT-280: with more rungs than fit, pointing at one draws it', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  for (let i = 0; i < 6; i++) await createBet(request, { placedDate: `2000-01-0${i + 1}`, gameDate: `2000-01-0${i + 1}`, rolloverId: `ro-${tag}`, ladder: none, stake: 10 * 2 ** i, odds: 2, betText: `${tag} r${i + 1}`, result: i < 5 ? 'won' : 'pending' });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:ro-${tag}`)}`);
  const popups = page.getByTestId('climb-popup').filter({ visible: true });
  await expect(page.getByTestId('climb-step')).toHaveCount(7);
  await expect(popups).toHaveCount(0);
  await page.getByTestId('climb-step').nth(6).hover();
  await expect(popups).toHaveCount(1);
  await expect(popups).toContainText(`${tag} r62.00`);
  await expect(popups).toBeInViewport({ ratio: 1 });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-280-popup.png` });
});
