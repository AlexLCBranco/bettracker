// BT-335: a spot he keeps losing: a red line in the rail, and in the bet window as soon as it is picked; the bet still saves.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const DAY = '2026-10-22';

test('BT-335: 1–7 on a spot is said in red in the rail and in the bet window, and stops nothing', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 950 });
  const [bad, fine] = [`${tag} missing players`, `${tag} rested`];
  const make = (i: number, result: string, spot: string, date = `2026-10-${10 + i}`) =>
    createBet(request, { book: tag, placedDate: date, gameDate: date, stake: 10, odds: 1.2, unitSize: 10, result, betText: `${tag} ${spot === bad ? 'bad' : 'fine'} ${i}`, legs: [{ sport: 'NBA', market: 'Moneyline', selection: `${tag} team ${i}`, odds: 1.2, result, spot }] });
  for (const [i, r] of ['won', 'lost', 'lost', 'lost', 'lost', 'lost', 'lost', 'lost'].entries()) await make(i + 1, r, bad);
  for (let i = 1; i <= 4; i++) await make(i, 'lost', fine);
  const open = await make(9, 'pending', bad, DAY);
  const said = '1–7 · You fall for it every time. STOP.';

  await page.goto('/');
  await page.locator(`tr[data-key="bet:${open.id}"] [data-col=profit]`).click();
  const line = page.locator('[data-testid=rail-record][data-kind=spot]');
  await expect(line).toHaveAttribute('data-state', 'bad');
  await expect(line).toContainText('last 30 days');
  await expect(line.getByTestId('rail-record-bets')).toHaveText('8 picks');
  await expect(line).toContainText('1–7');
  await expect(line).toContainText('12.5%');
  await expect(line.getByTestId('rail-record-bet')).toHaveCount(5);
  await expect(line.getByTestId('spot-says')).toHaveText(said);
  await expect(line.getByTestId('spot-warning')).toContainText('at average odds 1.20');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-335-rail.png` });
  await line.getByTestId('rail-record-bets').click();
  await expect(page.getByTestId('bets-popup-line')).toHaveCount(8);
  await page.keyboard.press('Escape');

  // the bet window: nothing on a spot with four picks, the sentence on the bad one
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('1.2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Selection', { exact: true }).fill(`${tag} again`);
  const spot = form.getByLabel('Spot', { exact: true });
  await spot.fill(fine);
  await expect(form.getByTestId('spot-warning')).toHaveCount(0);
  await spot.fill(bad);
  await expect(form.getByTestId('spot-warning')).toContainText(said);
  // off the list of suggestions
  await form.getByLabel('Stake', { exact: true }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-335-form.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.legs[0]?.selection === `${tag} again`)?.legs[0]?.spot).toBe(bad);

  // a leg of a combination has it too
  await page.getByRole('button', { name: 'Full form' }).click();
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await form.getByLabel('Leg 1 spot').fill(bad);
  await expect(form.getByTestId('spot-warning')).toHaveCount(1);
});
