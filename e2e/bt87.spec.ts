// BT-87: "Bank it if it wins", set when the bet is made: a win goes to Banked by itself, ready for its next leg.
import { betsTagged, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

async function newBet(page: Page, text: string, odds: string, tick: boolean) {
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Stake').fill('100');
  await dialog.getByLabel('Odds', { exact: true }).fill(odds);
  await dialog.getByLabel('Bet text').fill(text);
  const box = dialog.getByRole('checkbox', { name: 'Bank it if it wins' });
  if (tick) await box.check();
  return { dialog, box };
}

const one = async (request: import('@playwright/test').APIRequestContext, tag: string) => (await betsTagged(request, tag))[0]!;

test('BT-87: tick on the form, win → Banked by itself; Z undoes the banking too; a loss banks nothing', async ({ page, request, tag }) => {
  await page.goto('/');
  const { dialog } = await newBet(page, `${tag} safe`, '1.5', true);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.getByTestId('bet-row').filter({ hasText: tag });
  await expect(row.getByTestId('bank-on-win')).toBeVisible();
  expect((await one(request, tag)).bankOnWin).toBe(true);

  // win: banked, as the hand step does it (an open one-bet shot)
  await row.getByRole('button', { name: 'Mark Won' }).click();
  const shot = page.getByTestId('rollover-row').filter({ hasText: tag });
  await expect(shot).toHaveAttribute('data-outcome', 'open');
  await expect.poll(async () => (await one(request, tag)).banked).toBe(true);
  expect((await one(request, tag)).rolloverId).toMatch(/^ro-/);
  await expect(page.getByRole('status')).toContainText('Banked:');

  // undo the settle: pending again, not banked, still set to bank on a win
  await page.keyboard.press('Control+z');
  await expect.poll(async () => { const b = await one(request, tag); return [b.result, b.banked, b.rolloverId, b.bankOnWin]; }).toEqual(['pending', false, null, true]);
  await expect(row.getByTestId('bank-on-win')).toBeVisible();

  // lost: nothing banked, the mark goes away
  await row.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(row.getByTestId('result')).toHaveText('Lost');
  await saved(page);
  const lost = await one(request, tag);
  expect([lost.banked, lost.rolloverId]).toEqual([false, null]);
  await expect(row.getByTestId('bank-on-win')).toHaveCount(0);
});

test('BT-87: off at shot odds; "#bank" in quick add; the mark turned off before settling banks nothing', async ({ page, request, tag }) => {
  await page.goto('/');
  const { dialog, box } = await newBet(page, `${tag} shot`, '2.1', false);
  await expect(box).toBeDisabled();
  await dialog.getByLabel('Odds', { exact: true }).fill('1.6');
  await expect(box).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByTestId('quick-add').fill(`100 @1.3 ${tag} quick #bank`);
  await page.getByTestId('quick-add').press('Enter');
  await expect.poll(async () => (await betsTagged(request, tag)).length).toBe(1);
  expect(await one(request, tag)).toMatchObject({ bankOnWin: true, betText: `${tag} quick` });

  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.getByTestId('bet-row').filter({ hasText: tag });
  await row.getByTestId('bank-on-win').click();
  await expect(row.getByTestId('bank-on-win')).toHaveCount(0);
  await expect.poll(async () => (await one(request, tag)).bankOnWin).toBe(false);
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(row.getByTestId('result')).toHaveText('Won');
  await saved(page);
  expect((await one(request, tag)).banked).toBe(false);
});
