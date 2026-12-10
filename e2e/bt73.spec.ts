// BT-73: a dutch has its own label and its own Pre / Live / Post notes, above its splits'.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-73: label a pending dutch, write a dutch note, reload: both there, the splits untouched', async ({ page, request, tag }) => {
  const d = `${tag}-d`;
  const leg = (s: string) => [{ selection: `${tag} ${s}`, game: 'Magic @ Cavaliers', sport: 'NBA', market: '', odds: null, result: 'pending' }];
  const s1 = await createBet(request, { betText: '', dutchId: d, stake: 60, odds: 2, legs: leg('Franz 30 pts'), label: `${tag} own`, preAnalysis: 'split one pre' });
  const s2 = await createBet(request, { betText: '', dutchId: d, stake: 40, odds: 4, legs: leg('Franz 10 ass') });
  const open = async () => {
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(dutch).toBeVisible();
  };
  const dutch = page.locator(`[data-dutch-id="${d}"]`);
  const split = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  await page.goto('/');
  await open();

  // the dutch's dots are its own: split 1's Pre note does not light them
  await expect(dutch.getByTestId('desc-mark')).not.toHaveAttribute('data-filled', /./);
  await expect(dutch.getByTestId('label-chip')).toHaveCount(0);
  const before = (await dutch.boundingBox())!;

  // pending: the label button is on the row (not only in the ⋯ menu), next to the settle buttons
  await dutch.hover();
  const button = dutch.getByRole('button', { name: 'Label and actual result' });
  await expect(button).toBeVisible();
  await expect(button).toHaveText('+ label');
  // the table still fits: no sideways scroll, the ⋯ menu still in view
  expect(await page.getByTestId('bet-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await dutch.boundingBox())!.height).toBe(before.height);
  expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button.click();
  await page.getByRole('combobox', { name: 'Label' }).fill(`${tag} whole`);
  await page.getByRole('combobox', { name: 'Label' }).press('Enter');
  await expect(dutch.getByTestId('label-chip')).toHaveText(`${tag} whole`);
  // the split keeps its own label, and split 2 gets none
  await expect(split(s1).getByTestId('label-chip')).toHaveText(`${tag} own`);
  await expect(split(s2).getByTestId('label-chip')).toHaveCount(0);

  // T on the selected dutch opens the same editor, on the dutch's label
  await dutch.locator('td').nth(2).click();
  await page.keyboard.press('t');
  await expect(page.getByRole('combobox', { name: 'Label' })).toHaveValue(`${tag} whole`);
  await page.keyboard.press('Escape');

  // the notes box: the dutch's own first, headed by its name, then each split's
  await dutch.getByTestId('desc-mark').click();
  const box = page.locator(`[data-desc-for="dutch:${d}"]`);
  await expect(box.getByTestId('desc-bet')).toHaveCount(3);
  await expect(box.getByTestId('desc-bet').first()).toHaveAttribute('data-dutch-note', 'true');
  await expect(box.getByTestId('desc-bet').first()).toContainText(`${tag} Franz 30 pts / ${tag} Franz 10 ass ×2 · Magic vs Cavaliers`);
  await box.getByLabel(`Pre note: ${tag} Franz 30 pts / ${tag} Franz 10 ass ×2 · Magic vs Cavaliers`).fill('both sides of Franz');
  await page.getByTestId('stats').click({ position: { x: 4, y: 4 } });
  await expect(box).toHaveCount(0);
  await saved(page);
  await expect(dutch.getByTestId('desc-mark')).toHaveAttribute('data-filled', 'pre');

  await page.reload();
  await open();
  await expect(dutch.getByTestId('label-chip')).toHaveText(`${tag} whole`);
  await expect(dutch.getByTestId('desc-mark')).toHaveAttribute('data-filled', 'pre');
  await dutch.getByTestId('desc-mark').click();
  await expect(box.getByTestId('desc-bet').first().getByTestId('note-text')).toHaveText('both sides of Franz');
  await expect(box.getByTestId('desc-bet').nth(1).getByTestId('note-text')).toHaveText('split one pre');
  // nothing of the dutch's was written onto the splits
  const bets = await betsTagged(request, tag);
  expect(bets.map((b) => [b.label, b.preAnalysis]).sort()).toEqual([['', ''], [`${tag} own`, 'split one pre']].sort());
});
