// BT-188: a new ladder's goal starts at 20 units of its own money (Settings changes the 20); cleared, there is none.
import type { APIRequestContext, Page } from '@playwright/test';
import type { UnitSettings } from '../src/lib/units';
import { betsTagged, createBet, expect, saved, test, waitingLadder } from './helpers';

test.describe.configure({ mode: 'serial' });
let original: UnitSettings;
const putUnits = async (request: APIRequestContext, s: UnitSettings) => expect((await request.put('/api/units', { data: s })).ok()).toBe(true);
test.beforeEach(async ({ request }) => {
  original = (await (await request.get('/api/units')).json()) as UnitSettings;
  await putUnits(request, { unitSizes: { real: 50, bonus: null, hypothetical: 1000 }, offered: ['real', 'bonus', 'hypothetical'] });
});
test.afterEach(async ({ page, request }) => {
  await saved(page);
  await putUnits(request, original);
  await request.put('/api/settings', { data: { goalUnits: 20 } });
});
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-188-${name}.png` });
};

test('New ladder and the bet form: 20u of the money picked, whatever it starts with; typed or cleared, it stays so', async ({ page, request, tag }) => {
  await page.goto('/ladders');
  await page.getByRole('button', { name: 'New ladder' }).click();
  const w = page.getByRole('dialog', { name: 'New ladder' });
  await w.getByRole('radio', { name: 'Any amount' }).click();
  await expect(w.getByTestId('goal-hint')).toHaveText(/^20u = R\$\s1\.000,00$/);
  await w.getByLabel('Money', { exact: true }).selectOption('hypothetical');
  await expect(w.getByTestId('goal-hint')).toHaveText(/^20u = H\$\s20\.000,00$/);
  await w.getByLabel('Starts with').fill('1234.56');
  await expect(w.getByLabel('Goal amount')).toHaveValue('20u');
  await shot(page, 'new');
  await w.getByRole('button', { name: 'Start ladder' }).click();
  const line = waitingLadder(page, /1\.234,56/);
  await expect(line).toContainText(/goal H\$\s20\.000,00/);

  // its first bet keeps the goal it has
  await line.getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByTestId('goal-hint')).toHaveText(/^H\$\s20\.000,00 = 20u$/);
  await shot(page, 'form');
  await page.keyboard.press('Escape');

  // a plain bet made a ladder: follows the money until typed; cleared, no goal
  await page.getByRole('button', { name: 'Full form' }).click();
  await form.getByLabel('Ladder', { exact: true }).check();
  await expect(form.getByTestId('goal-hint')).toHaveText(/^20u = R\$\s1\.000,00$/);
  await form.getByLabel('Money', { exact: true }).selectOption('hypothetical');
  await expect(form.getByTestId('goal-hint')).toHaveText(/^20u = H\$\s20\.000,00$/);
  await form.getByLabel('Goal amount').fill('');
  await form.getByLabel('Money', { exact: true }).selectOption('real');
  await expect(form.getByLabel('Goal amount')).toHaveValue('');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} none`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.ladder).toMatchObject({ goalAmount: null });

  // its own box takes units too
  const row = page.getByTestId('rollover-row').filter({ hasText: `${tag} none` });
  await row.getByTestId('goal-add').click();
  await row.getByLabel('Goal amount').fill('15u');
  await row.getByRole('button', { name: 'Save goal' }).click();
  await expect(row.getByTestId('ladder-goal')).toHaveText(/of R\$\s750,00/);
});

test('started with one click it has the goal too, and Settings changes the 20', async ({ page, request, tag }) => {
  await page.goto('/settings');
  const box = page.getByLabel('Default ladder goal (units)');
  await expect(box).toHaveValue('20');
  await box.fill('30u');
  await box.press('Enter');
  await saved(page);
  await page.reload();
  await expect(box).toHaveValue('30');
  await shot(page, 'settings');
  for (const n of [1, 2]) await createBet(request, { money: 'hypothetical', betText: `${tag} win ${n}`, stake: 100, odds: 2, result: 'won', dutchId: `d-${tag}` });
  await page.goto('/ladders');
  await page.getByTestId('ladder-ready').filter({ hasText: tag }).getByRole('button', { name: /Start ladder/ }).click();
  await expect(waitingLadder(page, tag)).toContainText(/goal H\$\s30\.000,00/);
});
