// BT-101: "Bank it if it wins" is on Edit bet too (pending bets), starts at the bet's own setting, and saving writes it.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-101: the tick on Edit bet: on → row shows "banks on win"; greyed past 1.80; none on a settled bet', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} safe`, odds: 1.56, stake: 100, legs: [{ selection: `${tag} safe`, odds: 1.56 }] });
  const done = await createBet(request, { betText: `${tag} done`, odds: 1.5, stake: 100, result: 'won', legs: [{ selection: `${tag} done`, odds: 1.5 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-testid=bet-row][data-bet-id="${b.id}"]`);
  const dialog = page.getByRole('dialog', { name: 'Edit bet' });
  const box = dialog.getByRole('checkbox', { name: 'Bank it if it wins' });
  const edit = async (id: string) => {
    const r = page.locator(`[data-testid=bet-row][data-bet-id="${id}"]`);
    await r.hover();
    await r.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(dialog).toBeVisible();
  };

  await edit(b.id);
  await expect(box).toBeEnabled();
  await expect(box).not.toBeChecked();
  await box.check();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
  await expect(row.getByTestId('bank-on-win')).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag)).find((x) => x.id === b.id)!.bankOnWin).toBe(true);

  // again: on; odds past 1.80 grey it and it shows off
  await edit(b.id);
  await expect(box).toBeChecked();
  await dialog.getByLabel('Odds', { exact: true }).fill('1.90');
  await expect(box).toBeDisabled();
  await expect(box).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // a settled bet: no tick
  await edit(done.id);
  await expect(dialog.getByLabel('Odds', { exact: true })).toBeVisible();
  await expect(box).toHaveCount(0);
});
