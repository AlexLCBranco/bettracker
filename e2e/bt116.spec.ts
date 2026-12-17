// BT-116: a dutch below solo level with "Bank it if only one wins": exactly one selection won → Banked by itself.
import { betsTagged, expect, saved, test } from './helpers';
import type { Page } from '@playwright/test';

async function openLog(page: Page, a: string, b: string) {
  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('1000');
  await page.getByLabel('Selection 1 name').fill('Avdija 30 pts');
  await page.getByLabel('Selection 1 odds').fill(a);
  await page.getByLabel('Selection 2 name').fill('Morant 25 pts');
  await page.getByLabel('Selection 2 odds').fill(b);
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log dutch' });
  await dialog.getByLabel('Money').selectOption('real');
  return dialog;
}

test('BT-116: the box shows below solo level only; one W one L banks the dutch\'s return once; W changed to L unbanks', async ({ page, request, tag }) => {
  // at solo level (3.60 + 3.60 = 1.80) there is no box
  let dialog = await openLog(page, '3.6', '3.6');
  await expect(dialog.getByTestId('dutch-form-odds')).toHaveText('1.80');
  await expect(dialog.getByRole('checkbox', { name: 'No brainer' })).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Bank it if only one wins' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // the owner's example: 2.96 + 3.30 = 1.56
  dialog = await openLog(page, '2.96', '3.30');
  await expect(dialog.getByTestId('dutch-form-odds')).toHaveText('1.56');
  await dialog.getByRole('checkbox', { name: 'Bank it if only one wins' }).check();
  await dialog.getByLabel('Game(s)').fill(`${tag} WAS @ MEM`);
  await dialog.getByLabel('Game(s)').press('Enter');
  await dialog.getByLabel('Market(s)').fill('Points');
  await dialog.getByLabel('Market(s)').press('Enter');
  await dialog.getByLabel('Placed date').fill('01/01/2000');
  await dialog.getByLabel('Game date').fill('01/01/2000');
  await dialog.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await betsTagged(request, tag)).map((b) => b.bankOnWin)).toEqual([true, true]);

  await page.goto('/history');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.getByTestId('dutch-row');
  await expect(row.getByTestId('bank-on-win')).toHaveText('⤴ banks if one wins');
  await row.getByRole('button', { name: 'Dutch: pick winners' }).click();
  await page.getByRole('dialog', { name: 'Which splits won' }).getByRole('button', { name: /Avdija 30 pts won/ }).click();
  const state = async () => (await betsTagged(request, tag)).map((b) => [b.legs[0]!.selection, b.result, b.banked, !!b.rolloverId]).sort();
  await expect.poll(state).toEqual([
    ['Avdija 30 pts', 'won', true, true],
    ['Morant 25 pts', 'lost', false, false],
  ]);
  await expect(page.getByRole('status')).toContainText('Banked:');

  // the Banked tab: one entry, the dutch's return
  const won = (await betsTagged(request, tag)).find((b) => b.result === 'won')!;
  const ret = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.round(won.stake * won.odds * 100) / 100);
  await page.goto('/?tab=banked');
  await page.getByLabel('Search bets').fill(tag);
  const shots = page.getByTestId('rollover-row');
  await expect(shots).toHaveCount(1);
  await expect(shots.getByTestId('shot-line')).toContainText(new RegExp(`Banked R\\$\\s${ret.replace('.', '\\.')}`));

  // the won split changed to lost afterwards: not banked any more, and the other one winning alone banks that one
  const other = (await betsTagged(request, tag)).find((b) => b.result === 'lost')!;
  expect((await request.patch(`/api/bets/${won.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  await expect.poll(state).toEqual([
    ['Avdija 30 pts', 'lost', false, false],
    ['Morant 25 pts', 'lost', false, false],
  ]);
  const res = await (await request.patch(`/api/bets/${other.id}`, { data: { result: 'won' } })).json();
  expect([res.banked, typeof res.rolloverId]).toEqual([true, 'string']);
});
