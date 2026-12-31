// BT-350: a spot that pays, or is level, is said as loud as one he keeps losing: in the bet window and in the rail.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const DAY = '2026-10-22';

test('BT-350: green on 5–0, amber on 3–3, quiet under five picks; the bet still saves', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live day is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T15:00:00-03:00`));
  await page.setViewportSize({ width: 1900, height: 950 });
  const [pays, level, few] = [`${tag} rested`, `${tag} revenge`, `${tag} new coach`];
  const make = (i: number, result: string, spot: string, date = `2026-10-${10 + i}`) =>
    createBet(request, { book: tag, placedDate: date, gameDate: date, stake: 10, odds: 2, unitSize: 10, result, betText: `${spot} ${i}`, legs: [{ sport: 'NBA', market: 'Moneyline', selection: `${tag} team ${i}`, odds: 2, result, spot }] });
  for (let i = 1; i <= 5; i++) await make(i, 'won', pays);
  for (let i = 1; i <= 6; i++) await make(i, i % 2 ? 'won' : 'lost', level);
  for (let i = 1; i <= 4; i++) await make(i, 'won', few);
  const open = await make(9, 'pending', pays, DAY);
  const quiet = await make(9, 'pending', few, DAY);

  await page.goto('/');
  const line = page.locator('[data-testid=rail-record][data-kind=spot]');
  await page.locator(`tr[data-key="bet:${open.id}"] [data-col=profit]`).click();
  await expect(line).toHaveAttribute('data-state', 'good');
  await expect(line.getByTestId('spot-says')).toHaveText('5–0 · This spot pays.');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-350-rail.png` });
  await page.locator(`tr[data-key="bet:${quiet.id}"] [data-col=profit]`).click();
  await expect(line).toContainText('4–0');
  await expect(line.getByTestId('spot-warning')).toHaveCount(0);

  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Selection', { exact: true }).fill(`${tag} again`);
  const spot = form.getByLabel('Spot', { exact: true });
  const note = form.getByTestId('spot-warning');
  await spot.fill(few);
  await expect(note).toHaveCount(0);
  await spot.fill(level);
  await expect(note).toHaveAttribute('data-state', 'level');
  await expect(note.getByTestId('spot-says')).toHaveText('3–3 · Coin flip.');
  await spot.fill(pays);
  await expect(note).toHaveAttribute('data-state', 'good');
  await expect(note).toContainText(pays);
  await expect(note.getByTestId('spot-says')).toHaveText('5–0 · This spot pays.');
  // the record in big figures
  expect(await note.getByTitle('Won – lost').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(20);
  await form.getByLabel('Stake', { exact: true }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-350-form.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.legs[0]?.selection === `${tag} again`)?.legs[0]?.spot).toBe(pays);
});
