// BT-157: how sure he was of a bet, 1 to 5: set in the bet form, shown "3/5" on its row, changed and cleared.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('confidence: set 3, change to 5, clear; nothing else about the bet moves', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} pick`, stake: 40, unitSize: 20 });
  const stored = async () => {
    const { updatedAt, confidence, confidenceAt, ...rest } = (await betsTagged(request, tag))[0]!;
    void updatedAt;
    return { confidence, confidenceAt, rest };
  };
  const { rest } = await stored();
  await page.goto('/');
  const row = page.getByTestId('bet-row').filter({ hasText: tag });
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('confidence')).toHaveCount(0);
  const totals = page.getByTestId('stats');
  const before = (await totals.count()) ? await totals.first().innerText() : '';

  const press = async (n: number, lit: boolean) => {
    await row.hover();
    await row.getByRole('button', { name: 'Edit', exact: true }).click();
    const form = page.getByRole('dialog');
    await expect(form.getByText('How sure are you? 1 = a guess, 5 = as sure as you get.')).toBeVisible();
    const b = form.getByRole('button', { name: `Confidence ${n}`, exact: true });
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', String(lit));
    await page.keyboard.press('Control+Enter');
    await expect(form).toHaveCount(0);
    await saved(page);
  };
  await press(3, true);
  await expect(row.getByTestId('confidence')).toHaveText('3/5');
  const three = await stored();
  expect(three).toMatchObject({ confidence: 3, rest });
  await press(5, true);
  await expect(row.getByTestId('confidence')).toHaveText('5/5');
  const five = await stored();
  expect(five).toMatchObject({ confidence: 5, rest });
  expect(five.confidenceAt! > three.confidenceAt!).toBe(true);
  if (before) expect(await totals.first().innerText()).toBe(before);
  await press(5, false);
  await expect(row.getByTestId('confidence')).toHaveCount(0);
  expect(await stored()).toMatchObject({ confidence: null, confidenceAt: null, rest });
});
