// A rollover has its own label and its own Pre / Live / Post notes, above its bets' (as a dutch has, BT-73).
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('rollover: label it, write a note on it, reload: both there, its bets untouched', async ({ page, request, tag }) => {
  const r = `ro-${tag}`.replace(/[^A-Za-z0-9_-]/g, '');
  const b1 = await createBet(request, { betText: `${tag} first`, stake: 100, odds: 1.5, result: 'won', rolloverId: r, banked: true, label: `${tag} own`, preAnalysis: 'bet one pre' });
  const b2 = await createBet(request, { betText: `${tag} second`, stake: 150, odds: 1.4, result: 'lost', rolloverId: r });
  const shot = page.locator(`[data-key="rollover:${r}"]`);
  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  const open = async () => {
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(shot).toBeVisible();
  };
  await page.goto('/');
  await open();

  // the rollover's dots are its own: bet one's Pre note does not light them; no label yet
  await expect(shot.getByTestId('desc-mark')).not.toHaveAttribute('data-filled', /./);
  await expect(shot.getByTestId('label-chip')).toHaveCount(0);

  // a settled rollover has the label button on its row; the table still fits
  await shot.hover();
  const button = shot.getByRole('button', { name: 'Label and actual result' });
  await expect(button).toBeVisible();
  expect(await page.getByTestId('bet-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button.click();
  await page.getByRole('combobox', { name: 'Label' }).fill(`${tag} whole`);
  await page.getByRole('combobox', { name: 'Label' }).press('Enter');
  await expect(shot.getByTestId('label-chip')).toHaveText(`${tag} whole`);
  // bet one keeps its own label, bet two gets none
  await expect(row(b1).getByTestId('label-chip')).toHaveText(`${tag} own`);
  await expect(row(b2).getByTestId('label-chip')).toHaveCount(0);

  // T on the selected rollover opens the same editor; the injury button labels it an injury
  await shot.locator('td').nth(2).click();
  await page.keyboard.press('t');
  await expect(page.getByRole('combobox', { name: 'Label' })).toHaveValue(`${tag} whole`);
  await shot.getByTestId('injury-button').click();
  await page.getByRole('combobox', { name: 'Label' }).press('Enter');
  await expect(shot.getByTestId('injury-chip')).toBeVisible();
  // the rollover is one injury in the tally
  await expect(shot.getByTestId('injury-chip')).toHaveAttribute('title', /bet an injury has taken out \(of \d+\)/);
  // Ctrl+Z puts the label back
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect(shot.getByTestId('label-chip')).toHaveText(`${tag} whole`);

  // the notes box: the rollover's own first, headed by its name, then each bet's
  await shot.getByTestId('desc-mark').click();
  const box = page.locator(`[data-desc-for="rollover:${r}"]`);
  await expect(box.getByTestId('desc-bet')).toHaveCount(3);
  await expect(box.getByTestId('desc-bet').first()).toHaveAttribute('data-dutch-note', 'true');
  await expect(box.getByTestId('desc-bet').first()).toContainText('Rollover ×2');
  await box.getByLabel('Pre note: Rollover ×2').fill('riding the hot hand');
  await page.getByTestId('stats').click({ position: { x: 4, y: 4 } });
  await expect(box).toHaveCount(0);
  await saved(page);
  await expect(shot.getByTestId('desc-mark')).toHaveAttribute('data-filled', 'pre');

  await page.reload();
  await open();
  await expect(shot.getByTestId('label-chip')).toHaveText(`${tag} whole`);
  await expect(shot.getByTestId('desc-mark')).toHaveAttribute('data-filled', 'pre');
  await shot.getByTestId('desc-mark').click();
  await expect(box.getByTestId('desc-bet').first().getByTestId('note-text')).toHaveText('riding the hot hand');
  await expect(box.getByTestId('desc-bet').nth(1).getByTestId('note-text')).toHaveText('bet one pre');
  // nothing of the rollover's was written onto its bets
  const bets = await betsTagged(request, tag);
  expect(bets.map((b) => [b.label, b.preAnalysis]).sort()).toEqual([['', ''], [`${tag} own`, 'bet one pre']].sort());
  const notes = (await (await request.get('/api/dutch-notes')).json()) as { dutchId: string; label: string; preAnalysis: string }[];
  expect(notes.find((n) => n.dutchId === r)).toMatchObject({ label: `${tag} whole`, preAnalysis: 'riding the hot hand' });
});

test('an open rollover keeps its leg buttons: the label is in its ⋯ menu', async ({ page, request, tag }) => {
  const r = `ro-${tag}`.replace(/[^A-Za-z0-9_-]/g, '');
  await createBet(request, { betText: `${tag} banked`, stake: 100, odds: 1.5, result: 'won', rolloverId: r, banked: true });
  const shot = page.locator(`[data-key="rollover:${r}"]`);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(shot).toBeVisible();
  await shot.hover();
  await expect(shot.getByRole('button', { name: 'Label and actual result' })).toHaveCount(0);
  expect(await page.getByTestId('bet-table-scroll').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await shot.getByRole('button', { name: 'More rollover actions' }).click();
  await page.getByRole('menuitem', { name: 'Label' }).click();
  await page.getByRole('combobox', { name: 'Label' }).fill(`${tag} open one`);
  await page.getByRole('combobox', { name: 'Label' }).press('Enter');
  await expect(shot.getByTestId('label-chip')).toHaveText(`${tag} open one`);
});
