// BT-141: "Place all" puts every planned pick of a ladder on the same rung.
import { betsTagged, createBet, expect, openFinished, saved, test } from './helpers';

const ladder = (tag: string, planned: unknown[]) => ({ betText: `${tag} first`, stake: 100, odds: 2, money: 'hypothetical', legs: [{ sport: 'NBA', selection: `${tag} first`, odds: 2 }], rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false, planned } });
const pick = (tag: string, name: string, odds: number | null) => ({ id: name, selection: `${tag} ${name}`, odds, date: '2000-01-03' });

test('rung playing: both are legs of it in one click, one undo restores both; with no odds it stays planned', async ({ page, request, tag }) => {
  await createBet(request, ladder(tag, []));
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/ladders');
  const row = page.locator(`[data-rollover-id="${tag}-l"]`);
  const picks = row.getByTestId('planned-pick');
  const all = row.getByTestId('place-all');
  await row.getByTestId('plan-add').click();
  const form = row.getByTestId('plan-form');
  for (const [name, odds] of [['Pacers ML', '1.5'], ['Rockets ML', '1.8']]) {
    await expect(all).toHaveCount(0);
    await form.getByLabel('Planned pick').fill(`${tag} ${name}`);
    await form.getByLabel('Planned odds').fill(odds!);
    await form.getByRole('button', { name: 'Plan it' }).click();
  }
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(picks).toHaveCount(2);
  await saved(page);

  await expect(all).toHaveText('Place all as legs');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await all.click();
  await expect(picks).toHaveCount(0);
  await expect(row.getByTestId('rollover-odds')).toHaveText('5.40');
  await saved(page);
  const [rung, ...more] = await betsTagged(request, tag);
  expect(more).toEqual([]);
  expect(rung).toMatchObject({ stake: 100, odds: 5.4, type: 'combination' });
  expect(rung!.legs.map((l) => l.selection)).toEqual([`${tag} first`, `${tag} Pacers ML`, `${tag} Rockets ML`]);
  expect(rung!.ladder!.planned).toBeUndefined();
  await page.keyboard.press('Control+z');
  await expect(picks).toHaveCount(2);
  await expect(row.getByTestId('rollover-odds')).toHaveText('2.00');

  await row.getByTestId('plan-add').click();
  await form.getByLabel('Planned pick').fill(`${tag} Later`);
  await form.getByRole('button', { name: 'Plan it' }).click();
  await form.getByRole('button', { name: 'Close' }).click();
  await all.click();
  await expect(page.getByText(`Placed 2. Still planned: ${tag} Later, no odds yet`)).toBeVisible();
  await expect(picks).toHaveCount(1);
  await saved(page);
});

test('rung won: one combination on the whole payout; ladder over: all start a new one', async ({ page, request, tag }) => {
  await createBet(request, { ...ladder(tag, [pick(tag, 'Pacers ML', 1.5), pick(tag, 'Rockets ML', 1.8)]), result: 'won' });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.goto('/ladders');
  const row = page.locator(`[data-rollover-id="${tag}-l"]`);
  const picks = row.getByTestId('planned-pick');
  const all = row.getByTestId('place-all');
  await expect(all).toHaveText('Place all as next rung');
  await all.click();
  const rung = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(rung.getByLabel('Stake')).toHaveValue('200');
  await expect(rung.getByLabel('Odds', { exact: true })).toHaveValue('2.7');
  await expect(rung.getByTestId('total-odds-estimated')).toBeVisible();
  await rung.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(rung).toBeHidden();
  await expect(picks).toHaveCount(0);
  await saved(page);
  const next = (await betsTagged(request, tag)).find((b) => b.stake === 200)!;
  expect(next).toMatchObject({ type: 'combination', odds: 2.7, gameDate: '2000-01-03', rolloverId: `${tag}-l` });
  expect(next.legs.map((l) => l.selection)).toEqual([`${tag} Pacers ML`, `${tag} Rockets ML`]);
  await page.keyboard.press('Control+z');
  await expect(picks).toHaveCount(2);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(1);

  const first = (await betsTagged(request, tag))[0]!;
  expect((await request.patch(`/api/bets/${first.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  await page.reload();
  await openFinished(page, `${tag}-l`);
  await expect(all).toHaveText('Start new ladder with all');
  await all.click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByLabel('Stake')).toHaveValue('100');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(row.getByTestId('planned-pick')).toHaveCount(0);
  await saved(page);
  const fresh = (await betsTagged(request, tag)).find((b) => b.rolloverId !== `${tag}-l`)!;
  expect(fresh).toMatchObject({ type: 'combination', stake: 100, odds: 2.7, result: 'pending' });
  expect(fresh.legs).toHaveLength(2);
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('planned-pick')).toHaveCount(2);
  await saved(page);
});
