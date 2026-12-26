// 2026-12-05: a solo bet with a line selection ("Shai 30+") offers "Settle: Lost" once what happened is typed; only a
// click settles it, in the bet form and in the row's T editor.
import { betsTagged, createBet, expect, test } from './helpers';

test('bet form: "Settle: Lost" appears from the selection and what happened, and only a click sets the result', async ({ page, request, tag }) => {
  await page.goto('/history');
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Money').selectOption('real');
  await dialog.getByLabel('Stake').fill('10');
  await dialog.getByLabel('Odds', { exact: true }).fill('1.71');
  await dialog.getByLabel('Bet text').fill(`${tag} shai`);
  await dialog.getByLabel('What happened').fill('27 pts');
  await expect(dialog.getByTestId('settle-from-actual')).toHaveCount(0); // no selection yet
  await dialog.getByRole('combobox', { name: 'Selection' }).fill('Shai 30+');
  await dialog.getByLabel('What happened').click();
  await expect(dialog.getByTestId('settle-from-actual')).toHaveText('Settle: Lost');
  await expect(dialog.getByLabel('Result')).toHaveValue('pending'); // not on its own
  await dialog.getByTestId('settle-from-actual').click();
  await expect(dialog.getByLabel('Result')).toHaveValue('lost');
  await expect(dialog.getByTestId('settle-from-actual')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.result)).toEqual(['lost']);
});

test('row T editor: the settle toggle is off by default; switched on, Save settles the bet', async ({ page, request, tag }) => {
  const a = await createBet(request, { betText: `${tag} a`, legs: [{ sport: 'NBA', selection: 'Shai 30+' }] });
  const b = await createBet(request, { betText: `${tag} b`, legs: [{ sport: 'NBA', selection: 'Shai 30+' }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const box = page.getByRole('combobox', { name: 'Actual result and label' });

  // off by default: saves the actual only
  await page.locator(`[data-bet-id="${a.id}"]`).hover();
  await page.locator(`[data-bet-id="${a.id}"]`).getByRole('button', { name: 'Label and actual result' }).click();
  await box.fill('27 pts');
  await expect(page.getByTestId('settle-from-actual')).toHaveText('Settle: Lost');
  await box.press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).find((x) => x.id === a.id)?.legs[0]?.actual).toBe('27 pts');
  expect((await betsTagged(request, tag)).find((x) => x.id === a.id)!.result).toBe('pending');

  // switched on: the result goes with it
  await page.locator(`[data-bet-id="${b.id}"]`).hover();
  await page.locator(`[data-bet-id="${b.id}"]`).getByRole('button', { name: 'Label and actual result' }).click();
  await box.fill('31 pts');
  await page.getByTestId('settle-from-actual').click();
  await expect(page.getByTestId('settle-from-actual')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('annotator').getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await betsTagged(request, tag)).find((x) => x.id === b.id)?.result).toBe('won');
});
