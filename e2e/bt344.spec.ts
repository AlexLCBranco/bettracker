// BT-344: a cash-out above its stake goes to Banked by itself; one below it takes what is missing from a banked win.
import { betsTagged, createBet, expect, rowMenu, saved, test } from './helpers';

const DAY = '2000-01-04';
const WIN_DAY = '2000-01-03';

test('BT-344: a 0,9u cash-out covered from a 1,50 banked win reads even, the win is at 1.40, one undo takes both back', async ({ page, request, tag }) => {
  const base = { money: 'hypothetical', book: tag, stake: 100, unitSize: 100, type: 'solo' };
  const leg = (selection: string) => [{ sport: 'NBA', game: '', market: '', selection, odds: 1.5, result: 'pending', actual: '' }];
  const win = await createBet(request, { ...base, odds: 1.5, result: 'won', betText: `Jokic 5 ast ${tag}`, legs: leg('Jokic 5 ast'), gameDate: WIN_DAY, placedDate: WIN_DAY, bankOnWin: true });
  const out = await createBet(request, { ...base, odds: 1.7, result: 'cash-out', cashout: 90, betText: `Maxey 2 4q pts ${tag}`, legs: leg('Maxey 2 4q pts'), gameDate: DAY, placedDate: DAY });
  expect(win.banked).toBe(true);
  await page.goto(`/?sel=bet:${out.id}`);
  const row = page.locator(`tr[data-bet-id="${out.id}"]`);
  const banked = page.locator(`tr[data-bet-id="${win.id}"]`);
  await expect(row.getByTestId('result')).toContainText('Even-ish cash-out');

  await row.hover();
  await row.getByTestId('cover').click();
  const box = page.getByTestId('cover-window');
  const offer = box.getByTestId('cover-offer').filter({ hasText: tag });
  await expect(offer).toContainText(/1,5u → 1,4u/);
  await offer.click();
  await expect(box).toBeHidden();
  await saved(page);
  await expect(row.getByTestId('result')).toContainText('Even · covered 0,1u');
  await expect(row.getByTestId('cover-line')).toContainText('Covered 0,1u from Jokic 5 ast');
  await expect(row.getByTestId('cover')).toHaveCount(0);
  await expect(banked.getByTestId('cover-line')).toContainText('1.50 → 1.40 · covered Maxey 2 4q pts');
  await expect(banked).toContainText('@ 1.40');

  // the whiteboard says the same of either day, each read without the other
  const card = async (date: string) => (await (await request.get(`/api/cards?date=${date}&money=hypothetical`)).json()) as { cards: { net: number; pill: { label: string } }[] };
  expect(JSON.stringify(await card(DAY))).toContain('Even · covered 0,1u');
  expect(JSON.stringify(await card(WIN_DAY))).toContain('1.40');

  await page.reload();
  await expect(row.getByTestId('result')).toContainText('Even · covered 0,1u');
  await rowMenu(row, 'Take the cover off');
  await expect(row.getByTestId('result')).toContainText('Even-ish cash-out');
  await expect(banked.getByTestId('cover-line')).toHaveCount(0);
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('result')).toContainText('Even · covered 0,1u');
  await expect(banked.getByTestId('cover-line')).toHaveCount(1);
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === out.id)!.cover).toEqual([{ bet: win.id, amount: 10 }]);
});

test('BT-344: cashed out above its stake, a ticked bet is banked at what it paid', async ({ page, request, tag }) => {
  const b = await createBet(request, { money: 'hypothetical', book: tag, stake: 100, unitSize: 100, odds: 1.5, result: 'pending', betText: `Maxey 2 4q pts ${tag}`, gameDate: DAY, placedDate: DAY, bankOnWin: true });
  await page.goto(`/?sel=bet:${b.id}`);
  const row = page.locator(`tr[data-bet-id="${b.id}"]`);
  await row.getByRole('button', { name: /cash/i }).first().click();
  await page.getByRole('textbox', { name: /cash|amount|returned/i }).first().fill('115');
  await page.keyboard.press('Enter');
  await expect(row.getByTestId('result')).toContainText('Even-ish cash-out');
  await expect(row).toContainText('@ 1.15');
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ result: 'cash-out', cashout: 115, banked: true });
});
