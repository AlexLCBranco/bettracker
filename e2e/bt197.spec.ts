// BT-197: one ladder rung with a dutch and single legs. Owner's example: 1000 riding, the dutch pays 2.00, a single at 1.20.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test, viewMenu } from './helpers';

const LADDER = { goalRungs: null, goalAmount: null, taken: false };

async function openLadders(page: Page) {
  await page.goto('/ladders');
  await (await viewMenu(page)).getByRole('radio', { name: /Hypothetical/ }).click();
  await page.keyboard.press('Escape');
}
async function dutchRung(request: APIRequestContext, tag: string, planned?: unknown[]) {
  const id = `lad-${tag}`;
  for (const n of ['jokic', 'murray'])
    await createBet(request, { money: 'hypothetical', stake: 500, odds: 4, dutchId: `d-${tag}`, rolloverId: id, ladder: { ...LADDER, ...(planned ? { planned } : {}) }, legs: [{ selection: `${tag} ${n}`, odds: 4 }] });
  return id;
}

test('a single leg on a dutch rung: each settles on its own row, and the single multiplies the payout', async ({ page, request, tag }) => {
  const id = await dutchRung(request, tag);
  await openLadders(page);
  const row = page.locator(`[data-key="rollover:${id}"]`);
  await row.getByTestId('ladder-add-leg').click();
  const form = row.getByTestId('add-leg-form');
  // a second dutch: no
  await form.getByTestId('dutch-on-rung').click();
  await expect(page.getByText('one dutch per rung')).toBeVisible();
  await expect(page).toHaveURL(/\/ladders/);
  await form.getByLabel('New leg', { exact: true }).fill(`${tag} jokic`);
  await form.getByLabel('New leg odds').fill('1.2');
  await expect(form.getByTestId('add-leg-refused')).toContainText('is on this rung already');
  await form.getByLabel('New leg', { exact: true }).fill(`${tag} celtics`);
  await expect(form.getByTestId('add-leg-preview')).toContainText(/2\.00 → 2\.40, pays H\$\s2\.400,00/);
  await form.getByRole('button', { name: 'Add leg' }).click();
  await form.getByRole('button', { name: 'Close' }).click();

  const rung = page.getByTestId('dutch-rung-row');
  const single = page.getByTestId('single-leg-row');
  await expect(rung.getByTestId('dutch-odds')).toHaveText('2.40');
  await expect(rung.getByTestId('rung-bar')).toContainText('0 of 2 legs done');
  await expect(row.getByTestId('ladder-legs')).toHaveText('2 legs');
  await expect(single).toHaveCount(1);
  await expect(single).toContainText(`${tag} celtics`);
  await expect(page.getByTestId('leg-row')).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.stake, b.odds, b.legs.length])).toEqual([[500, 4.8, 2], [500, 4.8, 2]]);

  // one undo step takes it off, and it goes on again
  await page.keyboard.press('Control+z');
  await expect(single).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => [b.odds, b.type])).toEqual([[4, 'solo'], [4, 'solo']]);
  await row.getByTestId('ladder-add-leg').click();
  await form.getByLabel('New leg', { exact: true }).fill(`${tag} celtics`);
  await form.getByLabel('New leg odds').fill('1.2');
  await form.getByRole('button', { name: 'Add leg' }).click();
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(single).toHaveCount(1);
  await saved(page);

  // columns stay in line with the splits above it
  const x = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
  const split = (n: string) => page.getByTestId('bet-row').filter({ hasText: `${tag} ${n}` });
  const [a, b] = [await x(split('jokic').getByTestId('odds')), await x(single.getByTestId('odds'))];
  expect([Math.round(b.x), Math.round(b.width)]).toEqual([Math.round(a.x), Math.round(a.width)]);

  // the dutch is in: the split says so, the rung waits for the single
  await split('jokic').getByLabel('Mark Won').click();
  await expect(split('jokic').getByTestId('result')).toHaveText('Won');
  await split('murray').getByLabel('Mark Lost').click();
  await expect(rung.getByTestId('rung-bar')).toContainText('1 of 2 legs done');
  await expect(rung.getByTestId('dutch-settle')).toHaveCount(0);
  await expect(row.getByTestId('result')).toHaveText(/^Alive /);
  await single.getByLabel('Mark leg 1 Won').click();
  await expect(row.getByTestId('result')).toHaveText(/^Alive /);
  await row.getByTestId('next-rung').click();
  await expect(page.getByRole('dialog', { name: 'Add ladder rung' }).getByLabel('Stake')).toHaveValue('2400');
  await page.keyboard.press('Escape');

  // changed to lost: the ladder is over, though the dutch won
  await single.getByLabel(/Leg 1 result/).click();
  await single.getByLabel('Mark leg 1 Lost').click();
  await expect(row.getByTestId('result')).toHaveText('Dead');
  await expect(split('jokic').getByTestId('result')).toHaveText('Won');
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.result)).toEqual(['lost', 'lost']);
});

test('a dutch on a rung with a single, then a planned pick next to them', async ({ page, request, tag }) => {
  const id = `lad-${tag}`;
  const planned = [{ id: 'p1', selection: `${tag} lakers`, odds: 1.5, date: '' }];
  await createBet(request, { money: 'hypothetical', betText: `${tag} celtics`, stake: 1000, odds: 1.2, rolloverId: id, ladder: { ...LADDER, planned }, legs: [{ selection: `${tag} celtics`, odds: 1.2 }] });
  await openLadders(page);
  const row = page.locator(`[data-key="rollover:${id}"]`);
  await row.getByTestId('ladder-add-leg').click();
  await row.getByTestId('dutch-on-rung').click();
  for (const [i, n] of ['jokic', 'murray'].entries()) {
    await page.getByLabel(`Selection ${i + 1} name`).fill(`${tag} ${n}`);
    await page.getByLabel(`Selection ${i + 1} odds`).fill('4');
  }
  await page.getByRole('button', { name: 'Log as ladder rung' }).click();
  await page.getByRole('dialog', { name: 'Log dutch' }).getByRole('button', { name: 'Log 2 bets on this rung' }).click();
  await expect(page).toHaveURL(/\/ladders\?sel=/);
  const rung = page.getByTestId('dutch-rung-row');
  await expect(rung.getByTestId('dutch-odds')).toHaveText('2.40');
  await expect(page.getByTestId('single-leg-row')).toHaveCount(1);

  await row.getByTestId('planned-pick').getByRole('button', { name: 'Place as leg' }).click();
  await row.getByTestId('add-leg-form').getByRole('button', { name: 'Add leg' }).click();
  await expect(page.getByTestId('single-leg-row')).toHaveCount(2);
  await expect(rung.getByTestId('dutch-odds')).toHaveText('3.60');
  await expect(row.getByTestId('planned-pick')).toHaveCount(0);
  await expect(row.getByTestId('ladder-legs')).toHaveText('3 legs');

  // the dutch's own buttons settle the dutch, not the singles
  await rung.getByRole('button', { name: 'Dutch: all won' }).click();
  await expect(rung.getByTestId('rung-bar')).toContainText('1 of 3 legs done');
  await expect(row.getByTestId('result')).toHaveText(/^Alive /);
  // one void, one won: both sides of the dutch at 1.50
  await page.getByTestId('single-leg-row').filter({ hasText: 'celtics' }).getByLabel(/^Mark leg \d Void$/).click();
  await page.getByTestId('single-leg-row').filter({ hasText: 'lakers' }).getByLabel(/^Mark leg \d Won$/).click();
  await expect(row.getByTestId('take')).toContainText(/6\.000,00/);
  await page.screenshot({ path: 'test-results/bt197.png' });
});
