// The PP board's picks from elsewhere: the pending bets of the log (BT-359).
import type { APIRequestContext, Page } from '@playwright/test';
import type { PPBatch } from '../src/lib/pp';
import { listBatches } from './cleanup';
import { betsTagged, expect, saved, test } from './helpers';

const DAY = '2026-10-22';

async function make(request: APIRequestContext, tag: string) {
  const res = await request.post('/api/pp', { data: { name: `${tag} board`, placedDate: DAY, book: tag, stake: 0.5, targetOdds: 20, money: 'hypothetical', legs: [], tickets: [] } });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as PPBatch;
}
const open = async (page: Page, id: string) => {
  await page.goto(`/pp/${id}?tab=board`);
  await expect(page.getByTestId('board')).toBeVisible();
};
const col = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const texts = (page: Page, name: string) => col(page, name).getByTestId('board-card').evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')));

test('BT-359: the pending bets, all ticked, become cards in one step that Ctrl+Z takes back; the bets stay as they are', async ({ page, request, tag }) => {
  const solo = (selection: string, odds: number, over: Record<string, unknown> = {}) =>
    ({ type: 'solo', stake: 10, result: 'pending', betText: selection, odds, placedDate: DAY, gameDate: DAY, book: tag, legs: [{ sport: 'NBA', game: 'cle vs phi', market: '', selection, odds, result: over.result ?? 'pending', actual: '' }], ...over });
  const twice = [1, 2].map((n) => solo('Maxey 25 pts', 1.9, { pair: { id: `${tag}-p`, n } }));
  const res = await request.post('/api/bets', { data: [...twice, solo('Mobley 9 reb', 1.8), solo('Garland 7 ass', 2, { result: 'won' })] });
  expect(res.status(), await res.text()).toBe(201);
  const before = await betsTagged(request, tag);
  const b = await make(request, tag);
  await open(page, b.id);
  await page.getByRole('button', { name: 'From pending bets…' }).click();
  const win = page.getByRole('dialog', { name: 'From pending bets' });
  const rows = win.getByTestId('pending-pick');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Maxey 25 pts' })).toContainText('×2');
  await expect(win.getByRole('checkbox', { name: 'Mobley 9 reb' })).toBeChecked();
  await expect(win.getByRole('button', { name: 'Add 2 picks' })).toBeVisible();
  await win.getByRole('button', { name: 'None' }).click();
  await expect(win.getByRole('button', { name: 'Add', exact: true })).toBeDisabled();
  await win.getByRole('button', { name: 'All', exact: true }).click();
  await win.getByRole('checkbox', { name: 'Mobley 9 reb' }).uncheck();
  await win.getByRole('button', { name: 'Add 1 pick' }).click();
  await expect(win).toHaveCount(0);
  await expect.poll(() => texts(page, 'Mulling')).toEqual(['Maxey 25 pts @1.9']);
  // the bet's own game, written as the board writes it
  await expect(col(page, 'Mulling').getByTestId('board-card')).toContainText('Cavaliers @ 76ers');
  await saved(page);
  expect((await listBatches(request)).find((x) => x.id === b.id)).toMatchObject({ legs: [], board: { parked: [{ selection: 'Maxey 25 pts', pile: 'maybe', sport: 'NBA' }] } });

  // it is not offered twice
  await page.getByRole('button', { name: 'From pending bets…' }).click();
  await expect(rows.filter({ hasText: 'Maxey 25 pts' })).toContainText('already on the board');
  await expect(win.getByRole('checkbox', { name: 'Maxey 25 pts' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(win).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('board-card')).toHaveCount(0);
  await saved(page);
  expect(await betsTagged(request, tag)).toEqual(before);
});
