// BT-124: the top bar's odds box puts its odds on a banked bet: "Add to a banked bet" lists the banked shots with the
// total odds each would reach, and a pick opens that shot's next leg with the odds filled in.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const rid = (tag: string, s: string) => `${tag}-${s}`.replace(/[^A-Za-z0-9_-]/g, '');

test('BT-124: no "Add to a banked bet" with nothing banked', async ({ page }) => {
  // the live site has the owner's real banked bets: this one runs on the fresh local database only
  test.skip(!!process.env.E2E_BASE_URL, 'needs a database with nothing banked');
  await page.goto('/');
  await page.getByTestId('odds-box').fill('-500');
  await expect(page.getByTestId('odds-place')).toBeVisible();
  await expect(page.getByTestId('odds-bank')).toHaveCount(0);
});

test('BT-124: the list shows totals, Esc changes nothing, a pick opens the next leg and saving makes a rollover', async ({ page, request, tag }) => {
  // R$ 100 @ 1.55 won and banked (R$ 155); H$ 50 @ 1.30 banked later (H$ 65)
  const older = await createBet(request, { betText: `${tag} older`, stake: 100, odds: 1.55, result: 'won', money: 'real', rolloverId: rid(tag, 'a'), banked: true, placedDate: '2000-01-02', gameDate: '2000-01-02' });
  const newer = await createBet(request, { betText: `${tag} newer`, stake: 50, odds: 1.3, result: 'won', money: 'hypothetical', rolloverId: rid(tag, 'b'), banked: true, placedDate: '2000-01-03', gameDate: '2000-01-03' });
  await page.goto('/');
  const box = page.getByTestId('odds-box');
  await box.fill('-500'); // 1.20
  await page.getByTestId('odds-bank').click();
  const list = page.getByTestId('odds-bank-list');
  await expect(list).toBeVisible();
  const item = (b: typeof older) => list.locator(`[data-testid=odds-bank-item][data-rollover-id="${b.rolloverId}"]`);
  await expect(item(older)).toContainText(`${tag} older`);
  await expect(item(older)).toContainText(/R\$\s155,00/);
  await expect(item(older)).toContainText('@ 1.55');
  await expect(item(older).getByTestId('odds-bank-total')).toHaveText(/^1\.86\s*Shot$/i);
  await expect(item(newer).getByTestId('odds-bank-total')).toHaveText(/^1\.56\s*Pepsi$/i);
  // newest first
  const ids = await list.getByTestId('odds-bank-item').evaluateAll((els) => els.map((e) => e.getAttribute('data-rollover-id')));
  expect(ids.indexOf(newer.rolloverId)).toBeLessThan(ids.indexOf(older.rolloverId));
  await page.screenshot({ path: 'test-results/bt124-list.png' });

  // Esc closes the list and changes nothing (the odds stay typed); so does a click outside
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(box).toHaveValue('-500');
  await expect(page.getByRole('dialog', { name: 'Add rollover leg' })).toHaveCount(0);
  await page.getByTestId('odds-bank').click();
  await expect(list).toBeVisible();
  await page.mouse.click(800, 600);
  await expect(list).toBeHidden();
  expect((await betsTagged(request, tag)).length).toBe(2);

  // fractional odds work too: 1/5 = 1.20; the pick opens the older shot's next leg with them
  await box.fill('1/5');
  await page.getByTestId('odds-bank').click();
  await item(older).click();
  const form = page.getByRole('dialog', { name: 'Add rollover leg' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Stake')).toHaveValue('155');
  await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('1.2');
  await expect(form.getByTestId('whatif-preview').getByTestId('whatif-odds')).toHaveText('1.86');
  await form.getByLabel('Bet text').fill(`${tag} second`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const chain = (await betsTagged(request, tag)).filter((b) => b.rolloverId === older.rolloverId);
  expect(chain).toHaveLength(2);
  expect(chain.find((b) => b.betText === `${tag} second`)).toMatchObject({ stake: 155, odds: 1.2, result: 'pending' });
});
