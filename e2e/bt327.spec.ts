// BT-327: the bet and dutch windows name his bets on the earlier meetings of the game typed.
import { createBet, expect, test } from './helpers';

const DAY = '2026-12-29';
const at = (id: string, date: string, away: string, home: string) => [`00226000${id}`, date, away, home, `${date}T23:30:00Z`];
const schedule = { teams: [], games: [at('01', '2026-11-20', 'LAC', 'IND'), at('02', '2026-12-12', 'LAC', 'IND'), at('05', DAY, 'IND', 'LAC'), at('06', DAY, 'MIA', 'CHI')] };

test('BT-327: "You bet this matchup before" under the game, in a solo, a leg row and a dutch', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live schedule and the live day are not the test’s');
  await page.route('**/api/nba-schedule', (r) => r.fulfill({ json: schedule }));
  // a clock that runs: the window opened last is the one in use
  await page.clock.install({ time: new Date(`${DAY}T15:00:00-03:00`) });
  const make = (gameDate: string, name: string, result: string) => createBet(request, { placedDate: gameDate, gameDate, betText: `${tag} ${name}`, money: 'hypothetical', result, legs: [{ sport: 'NBA', game: 'Clippers @ Pacers', selection: `${tag} ${name}`, odds: 2, result }] });
  const newest = await make('2026-12-12', 'Pacers ML', 'won');
  for (const n of ['one', 'two', 'three', 'four']) await make('2026-11-20', n, 'lost');

  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const line = form.getByTestId('bets-before');
  await form.getByLabel('Sport', { exact: true }).fill('NBA');
  await form.getByLabel('Game', { exact: true }).fill('Heat @ Bulls');
  await expect(form.getByLabel('Game', { exact: true })).toHaveValue('Heat @ Bulls');
  await expect(line).toHaveCount(0);
  await form.getByLabel('Game', { exact: true }).fill('Pacers @ Clippers');
  await expect(line).toHaveText(new RegExp(`^You bet this matchup before: ${tag} Pacers ML · won · 12 Dec.* · lost · 20 Nov.* · lost · 20 Novand 2 more$`));
  await expect(line.getByTestId('bet-before')).toHaveCount(3);
  await form.getByLabel('Selection', { exact: true }).fill('half typed');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-327.png` });
  // the bet opens beside it, and this window stops (one at a time); taken back, what was typed is still there
  const [tab] = await Promise.all([page.context().waitForEvent('page'), line.getByRole('link').first().click()]);
  if (process.env.SHOT) {
    await tab.waitForTimeout(3000);
    await tab.screenshot({ path: `${process.env.SHOT}-327-tab.png` });
  }
  await expect(tab.locator(`tr[data-key="bet:${newest.id}"]`)).toHaveAttribute('data-selected', 'true');
  await expect(page.getByTestId('other-tab')).toBeVisible();
  await expect(form).toBeHidden();
  await page.getByRole('button', { name: 'Use here' }).click();
  await expect(page.getByTestId('other-tab')).toHaveCount(0);
  await expect(form.getByLabel('Selection', { exact: true })).toHaveValue('half typed');
  await expect(form.getByLabel('Game', { exact: true })).toHaveValue('Pacers @ Clippers');
  await expect(line).toBeVisible();
  await tab.close();

  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await form.getByLabel('Leg 1 game').fill('Pacers @ Clippers');
  await form.getByLabel('Leg 2 game').fill('IND vs LAC');
  await expect(form.getByTestId('leg-row').nth(0).getByTestId('bets-before')).toBeVisible();
  await expect(line).toHaveCount(1);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-327-legs.png` });

  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const n of [1, 2]) {
    await page.getByLabel(`Selection ${n} name`).fill(`${tag} side ${n}`);
    await page.getByLabel(`Selection ${n} odds`).fill('3');
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const log = page.getByRole('dialog', { name: 'Log dutch' });
  await log.getByLabel('Sport').fill('NBA');
  await log.getByLabel('Selection 1 game').selectOption({ label: 'Other…' });
  await log.getByLabel('Selection 1 game').fill('Pacers @ Clippers');
  await expect(log.getByTestId('bets-before')).toHaveCount(1);
  await expect(log.getByTestId('bets-before')).toContainText('Pacers ML · won · 12 Dec');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-327-dutch.png` });
});
