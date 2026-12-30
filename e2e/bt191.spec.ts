// BT-191: the "Tonight" list: football only from footykit's My Slate (its stars are in this browser), and a chip per sport.
import { createBet, expect, test } from './helpers';

const DAY = '2026-10-22'; // the schedule fixture has Cavaliers @ 76ers and Nuggets @ Thunder
const teams = Object.fromEntries(['Flamengo', 'Palmeiras', 'Arsenal', 'Chelsea', 'Santos', 'Bahia', 'Lazio', 'Roma'].map((n, i) => [String(i), { name: `${n} FC`, short: n, abbr: n.slice(0, 3).toUpperCase() }]));
const snapshot = { teams, matches: [0, 1, 2, 3].map((i) => ({ id: `90000${i}`, t: `${DAY}T${18 + i}:00Z`, h: String(2 * i), a: String(2 * i + 1) })) };

test('BT-191: My Slate is listed, a hidden sport keeps its game with a bet, and stays hidden', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  let asked = 0;
  await page.route('**/football/data/snapshot.json', (r) => (asked++, r.fulfill({ json: snapshot })));
  await page.addInitScript(() => localStorage.setItem('fk:picks:v1', '["900000","900001"]'));
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 870 });
  await createBet(request, { placedDate: DAY, gameDate: DAY, legs: [{ sport: 'Football', game: 'Santos x Bahia', selection: `${tag} santos`, odds: 2 }] });
  await page.goto('/');

  const keys = () => page.getByTestId('rail-game').evaluateAll((els) => els.map((e) => e.getAttribute('data-game')));
  const [fla, ars, san, cavs, okc] = ['flamengo vs palmeiras', 'arsenal vs chelsea', 'bahia vs santos', '76ers vs cavaliers', 'nuggets vs thunder'];
  await expect.poll(keys).toEqual([fla, ars, cavs, okc, san]);
  const chip = page.locator('[data-testid=rail-sport][data-sport=Football]');
  await expect(chip).toHaveText('✓Football');
  await expect(chip).toHaveAttribute('title', 'Football games are shown. Click to hide the ones with no bet.');
  await chip.click();
  await expect(chip).toHaveText('✕Football · 2 hidden');
  await expect.poll(keys).toEqual([cavs, okc, san]);
  if (process.env.SHOT) await page.getByTestId('day-rail').screenshot({ path: `${process.env.SHOT}-191.png` });

  await page.reload();
  await expect(chip).toHaveText('✕Football · 2 hidden');
  await expect.poll(keys).toEqual([cavs, okc, san]);
  await chip.click();
  await expect.poll(keys).toEqual([fla, ars, cavs, okc, san]);
  // BT-324: the mark flips with the click
  await expect(chip).toHaveText('✓Football');
  // the click is a step of ← →
  await page.goBack();
  await expect(chip).toHaveText('✕Football · 2 hidden');
  await expect(chip).toHaveAttribute('title', 'Football games with no bet are hidden. Click to show them.');
  await expect(page.locator('[data-testid=rail-sport][data-sport=NBA]')).toHaveText('✓NBA');
  expect(asked).toBe(2);
});
