// BT-339: one more no brainer on what an open one is on asks first; the rows and the card say it.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-339: "Are you sure?" on a second no brainer, Cancel saves nothing, Save it gives four rows with DOUBLE NO BRAINER, another line STACKED', async ({ page, request, tag }) => {
  const who = `Maxey${tag.replace(/\W|\d/g, '')}`;
  const pick = `${who} 2 4q pts`;
  const pair = crypto.randomUUID();
  const twice = [1, 2].map((n) => ({ result: 'pending', placedDate: '2000-01-01', gameDate: '2000-01-01', book: tag, betText: pick, stake: 10, odds: 1.5, noBrainer: true, part: '4q', pair: { id: pair, n }, legs: [{ sport: 'NBA', game: 'Sixers @ Knicks', market: 'Points', selection: pick, odds: 1.5 }] }));
  expect((await request.post('/api/bets', { data: twice })).status()).toBe(201);
  await page.goto('/');
  await page.getByRole('tab', { name: /^All/ }).click();
  await expect(page.locator('tr[data-bet-id]').filter({ hasText: who })).toHaveCount(2);
  // logged twice with one save is no double
  await expect(page.getByTestId('mark-chip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const fill = async (selection: string) => {
    await form.getByLabel('Type', { exact: true }).selectOption('solo');
    await form.getByLabel('Stake', { exact: true }).fill('10');
    await form.getByLabel('Odds', { exact: true }).fill('1.5');
    await form.getByLabel('Book', { exact: true }).fill(tag);
    await form.getByLabel('Sport', { exact: true }).fill('NBA');
    await form.getByLabel('Game', { exact: true }).fill('Sixers @ Knicks');
    await form.getByLabel('Market', { exact: true }).fill('Points');
    await form.getByLabel('Selection', { exact: true }).fill(selection);
    await form.getByLabel(/game date/i).fill('01/01/2000');
    await form.getByRole('checkbox', { name: /no brainer/i }).check();
  };
  await fill(`${pick} @4q`);
  const save = form.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  const sure = page.getByTestId('sure');
  await expect(sure).toContainText(`You already have 2 no brainers on ${pick}`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-339-ask.png` });
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeVisible();
  expect(await betsTagged(request, tag)).toHaveLength(2);
  await save.click();
  await sure.getByRole('button', { name: 'Save it' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(4);

  await page.getByRole('tab', { name: /^All/ }).click();
  await page.getByLabel('Search bets').fill(who);
  const rows = page.locator('tr[data-bet-id]').filter({ hasText: who });
  await expect(rows).toHaveCount(4);
  for (const r of await rows.all()) await expect(r.getByTestId('mark-chip')).toHaveText(['Double no brainer']);

  // the quick-add box asks too (on today's date, so not about the four above)
  const quick = async (n: number) => {
    await page.getByTestId('quick-add').fill(`10 @1.8 ${who} ${n} pts @3q #nb`);
    await page.getByTestId('quick-add').press('Escape');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
  };
  await quick(6);
  await expect(page.getByTestId('quick-add')).toHaveValue('');
  await expect(sure).toBeHidden();
  await quick(4);
  await expect(sure).toContainText(`${who} misses 4, both lose.`);
  await sure.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('quick-add')).not.toHaveValue('');
  await page.getByTestId('quick-add').fill('');
  await saved(page);
  await createBet(request, { book: tag, betText: `${who} 4 4q pts`, stake: 10, odds: 1.8, noBrainer: true, part: '4q', legs: [{ sport: 'NBA', game: 'Sixers @ Knicks', market: 'Points', selection: `${who} 4 4q pts`, odds: 1.8 }] });
  await page.reload();
  await page.getByRole('tab', { name: /^All/ }).click();
  await page.getByLabel('Search bets').fill(who);
  await expect(page.getByTestId('mark-chip').filter({ hasText: 'Double' })).toHaveCount(4);
  await expect(page.getByTestId('mark-chip').filter({ hasText: 'Stacked' })).toHaveCount(5);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-339-rows.png` });
});
