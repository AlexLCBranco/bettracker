// BT-86: a label can carry a link: typed after the #label, its chip shows a small ↗ that opens it in a new tab.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-86: add, open (new tab), change and remove a label link on a bet; a label without one is as before', async ({ page, context, request, tag }) => {
  // the link's site is answered here, never fetched
  await context.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>linked</title>ok' }));
  const s = await createBet(request, { betText: `${tag} solo`, legs: [{ selection: `${tag} solo`, odds: 2 }] });
  const plain = await createBet(request, { betText: `${tag} plain`, label: `${tag} plain`, legs: [{ selection: `${tag} plain`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${s.id}"]`);
  const edit = async (text: string) => {
    await row.hover();
    await row.getByRole('button', { name: 'Label and actual result' }).click();
    const box = page.getByLabel('Actual result and label');
    await box.fill(text);
    await page.getByTestId('annotator').getByRole('button', { name: 'Save' }).click();
    await saved(page);
  };

  // a label without a link: no ↗
  await expect(page.locator(`[data-bet-id="${plain.id}"]`).getByTestId('label-chip')).toHaveText(`${tag} plain`);
  await expect(page.locator(`[data-bet-id="${plain.id}"]`).getByTestId('label-link')).toHaveCount(0);

  // add
  const one = `https://example.com/${tag}/one`;
  await edit(`24 pts #${tag} read ${one}`);
  await expect(row.getByTestId('label-chip')).toHaveText(`${tag} read`);
  await expect(row.getByTestId('label-link')).toHaveAttribute('href', one);
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === s.id)?.labelLink).toBe(one);
  expect((await betsTagged(request, tag)).find((b) => b.id === s.id)!.label).toBe(`${tag} read`);

  // open: a new tab, this page stays
  const [popup] = await Promise.all([context.waitForEvent('page'), row.getByTestId('label-link').click()]);
  await popup.waitForLoadState();
  expect(popup.url()).toBe(one);
  await popup.close();
  await expect(page.getByTestId('annotator')).toHaveCount(0);

  // the editor shows the link after the label; change it
  await row.hover();
  await row.getByRole('button', { name: 'Label and actual result' }).click();
  await expect(page.getByLabel('Actual result and label')).toHaveValue(`24 pts #${tag} read ${one}`);
  await page.keyboard.press('Escape');
  const two = `https://example.com/${tag}/two`;
  await edit(`24 pts #${tag} read ${two}`);
  await expect(row.getByTestId('label-link')).toHaveAttribute('href', two);

  // remove: the label stays, the ↗ goes
  await edit(`24 pts #${tag} read`);
  await expect(row.getByTestId('label-link')).toHaveCount(0);
  await expect(row.getByTestId('label-chip')).toHaveText(`${tag} read`);
  await expect.poll(async () => (await betsTagged(request, tag)).find((b) => b.id === s.id)?.labelLink).toBe('');
});

test("BT-86: a dutch's own label can carry a link", async ({ page, request, tag }) => {
  const d = `${tag}-d`;
  const leg = (x: string) => [{ selection: `${tag} ${x}`, game: 'Magic @ Cavaliers', sport: 'NBA', market: '', odds: null, result: 'pending' }];
  await createBet(request, { betText: '', dutchId: d, stake: 60, odds: 2, legs: leg('Franz 30 pts') });
  await createBet(request, { betText: '', dutchId: d, stake: 40, odds: 4, legs: leg('Franz 10 ass') });
  const dutch = page.locator(`[data-dutch-id="${d}"]`);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await dutch.hover();
  await dutch.getByRole('button', { name: 'Label and actual result' }).click();
  const link = `https://example.com/${tag}/dutch`;
  await page.getByRole('combobox', { name: 'Label' }).fill(`${tag} whole ${link}`);
  await page.getByRole('combobox', { name: 'Label' }).press('Enter');
  await expect(dutch.getByTestId('label-chip')).toHaveText(`${tag} whole`);
  await expect(dutch.getByTestId('label-link')).toHaveAttribute('href', link);
  await saved(page);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(dutch.getByTestId('label-link')).toHaveAttribute('href', link);
});
