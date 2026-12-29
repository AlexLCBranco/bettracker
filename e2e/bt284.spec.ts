// BT-284: "Number them": each bet the record counted has its number, and the last one is the header's.
import type { Page } from '@playwright/test';
import { createBet, expect, test, viewMenu } from './helpers';

const only = (page: Page, tag: string) =>
  page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });

test('BT-284: the losses numbered on the Bets page and behind the Analytics record', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await only(page, tag);
  const on = (day: number) => ({ book: `${tag} book`, stake: 100, placedDate: `2000-01-0${day}`, gameDate: `2000-01-0${day}` });
  await createBet(request, { ...on(1), betText: `${tag} first`, result: 'lost' });
  for (const x of ['a', 'b']) await createBet(request, { ...on(2), betText: `${tag} split ${x}`, result: 'lost', odds: 3, dutchId: `d-${tag}` });
  await createBet(request, { ...on(3), betText: `${tag} last`, result: 'lost' });
  await createBet(request, { ...on(4), betText: `${tag} win`, result: 'won' });
  await createBet(request, { ...on(5), betText: `${tag} rung`, result: 'lost', rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');

  const record = page.getByTestId('stat-record');
  const number = page.getByTestId('record-number');
  const them = page.getByLabel('Number them');
  await expect(record).toHaveText('1W / 3L');
  await expect(them).toHaveCount(0);
  await record.getByRole('button', { name: '3L' }).click();
  await expect(them).not.toBeChecked();
  await expect(number).toHaveCount(0);
  await them.check();
  // the newest is on top, with the header's number; a dutch has one
  await expect(number).toHaveText(['#3', '#2', '#1']);
  await expect(page.getByTestId('dutch-row').getByTestId('record-number')).toHaveText('#2');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-284.png` });

  // a step of ← →, and off again once the filter is left
  await page.getByTestId('page-back').click();
  await expect(them).not.toBeChecked();
  await expect(number).toHaveCount(0);
  await page.getByTestId('page-forward').click();
  await expect(number).toHaveCount(3);
  await record.getByRole('button', { name: '0W' }).click();
  await expect(them).not.toBeChecked();
  await expect(number).toHaveCount(0);
  await record.getByRole('button', { name: '0L' }).click();
  await expect(them).not.toBeChecked();

  await page.goto('/analytics');
  await page.getByTestId('an-winrate').getByRole('button', { name: '3L' }).click();
  const popup = page.getByTestId('bets-popup');
  await expect(popup.getByTestId('bets-popup-title')).toHaveText('Lost · 3 bets');
  await expect(popup.getByTestId('record-number')).toHaveCount(0);
  await popup.getByLabel('Number them').check();
  await expect(popup.getByTestId('record-number')).toHaveText(['#3', '#2', '#1']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-284-an.png` });
  await page.keyboard.press('Escape');
  await expect(popup).toHaveCount(0);
  await page.getByTestId('an-winrate').getByRole('button', { name: '3L' }).click();
  await expect(popup.getByLabel('Number them')).not.toBeChecked();
});

test('BT-284: a won bet made rung 1 keeps its number, on its ladder', async ({ page, request, tag }) => {
  await only(page, tag);
  const on = (day: number) => ({ book: `${tag} book`, stake: 100, placedDate: `2000-01-0${day}`, gameDate: `2000-01-0${day}` });
  await createBet(request, { ...on(1), betText: `${tag} old`, result: 'won' });
  const won = await createBet(request, { ...on(2), betText: `${tag} from`, odds: 2, result: 'won' });
  const ladder = { goalRungs: null, goalAmount: null, taken: false, from: [won.id] };
  expect((await request.patch(`/api/bets/${won.id}`, { data: { rolloverId: `ro-${tag}`, ladder } })).ok()).toBe(true);
  await createBet(request, { ...on(3), betText: `${tag} died`, stake: 200, result: 'lost', rolloverId: `ro-${tag}`, ladder });
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.getByTestId('stat-record').getByRole('button', { name: '2W' }).click();
  await page.getByLabel('Number them').check();
  await expect(page.getByTestId('record-number')).toHaveText(['#2 · rung 1', '#1']);
  await expect(page.locator(`[data-key="rollover:ro-${tag}"]`).getByTestId('record-number')).toBeVisible();
});
