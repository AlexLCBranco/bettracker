// BT-250: a ladder started with only what a won bet won: the bet stays a plain won row, and the ladder waits with the winnings.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-250: only the winnings start the ladder, the bet stays a plain win', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const won = await createBet(request, { betText: `${tag} winner`, stake: 1000, odds: 2.02, result: 'won' });
  await createBet(request, { betText: `${tag} bonus`, stake: 10, odds: 3, result: 'won', money: 'bonus' });
  await page.goto('/ladders');
  await page.getByRole('button', { name: 'New ladder' }).click();
  const w = page.getByRole('dialog', { name: 'New ladder' });
  await w.getByRole('radio', { name: 'From a win' }).click();
  await w.getByLabel('Search your wins').fill(tag);
  // bonus: its winnings are all that rides already
  await w.getByRole('option').filter({ hasText: 'bonus' }).click();
  await expect(w.getByLabel(/Only the winnings/)).toHaveCount(0);
  await w.getByRole('option').filter({ hasText: 'winner' }).click();
  const tick = w.getByLabel(/^Only the winnings \(R\$\s1\.020,00\)$/);
  const start = w.getByLabel('Starts with');
  await expect(tick).not.toBeChecked();
  await expect(start).toHaveValue('2020');
  await expect(w).toContainText('This bet becomes rung 1.');
  await tick.check();
  await expect(start).toHaveValue('1020');
  await expect(w).toContainText(/Only what this bet won goes on rung 1\. Its R\$\s1\.000,00 stake stays yours\./);
  await tick.uncheck();
  await expect(start).toHaveValue('2020');
  await tick.check();
  if (process.env.SHOT) await w.screenshot({ path: `${process.env.SHOT}-250.png` });
  await w.getByRole('button', { name: 'Start ladder' }).click();
  const line = page.getByTestId('ladder-waiting').filter({ hasText: `${tag} winner` });
  await expect(line).toContainText(/R\$\s1\.020,00/);
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === won.id)).toMatchObject({ rolloverId: null, ladder: null, result: 'won' });

  await line.getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByLabel('Stake')).toHaveValue('1020');
  await expect(form.getByTestId('from-win')).toContainText(/it won R\$\s1\.020,00/);
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} climbs`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(line).toHaveCount(0);
  await saved(page);
  const rung = (await betsTagged(request, tag)).find((b) => b.betText === `${tag} climbs`)!;
  expect(rung).toMatchObject({ stake: 1020, source: { kind: 'bet-win', of: 'bet', id: won.id } });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${rung.rolloverId}`)}`);
  await expect(page.locator(`[data-ladder="${rung.rolloverId}"]`).getByTestId('climb-start')).toHaveText(`Won bet: ${tag} winner`);

  // its row: a plain win, its own line as it was, and where the winnings are
  await page.goto(`/?sel=${encodeURIComponent(`bet:${won.id}`)}`);
  const row = page.locator(`[data-testid="bet-row"][data-bet-id="${won.id}"]`);
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(row).toHaveAttribute('data-tone', 'win');
  await expect(row.getByTestId('to-ladder')).toBeVisible();
  await expect(row.getByTestId('profit')).toContainText('1.020,00');
});
