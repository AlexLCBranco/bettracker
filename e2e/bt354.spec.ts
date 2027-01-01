// BT-354: hypothetical bonus: a hypothetical mission pays it, it is a line of its own under the H$, and an H$ PP batch
// or bet is paid from it.
import type { Page } from '@playwright/test';
import { listEntries } from './cleanup';
import { betsTagged, createBet, expect, newMission, openFinishedMissions, saved, test } from './helpers';

const DAY = { placedDate: '2000-01-02', gameDate: '2000-01-02' };
const BONUS = /^H\$\s1\.000,00 bonus$/;
/** A hypothetical mission of H$ 100 that pays 1000, met by one lost bet made for it. */
async function metMission(page: Page, request: Parameters<typeof createBet>[0], tag: string, pays: 'bonus' | 'hypothetical') {
  const m = await newMission(page, tag, '100', async (form) => {
    await form.getByLabel('Bets that count').selectOption('hypothetical');
    // hypothetical bonus unless told
    await expect(form.getByLabel('Reward money')).toHaveValue('bonus');
    await expect(form.getByLabel('Reward money').locator('option')).toHaveText(['Hypothetical (H$)', 'Hypothetical bonus']);
    await form.getByLabel('Reward money').selectOption(pays);
    await form.getByLabel('Reward', { exact: true }).fill('1000');
  });
  const missions = (await (await request.get('/api/missions')).json()) as { id: string; task: string }[];
  const id = missions.find((x) => x.task.includes(tag))!.id;
  await createBet(request, { betText: `${tag} made`, book: tag, stake: 100, money: 'hypothetical', result: 'lost', source: { kind: 'mission', mission: id }, ...DAY });
  await page.reload();
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);
  await openFinishedMissions(page);
  return m;
}
const bookLine = (page: Page, tag: string) => page.getByTestId('balances-hypothetical').getByTestId('bankroll-book-hypo-bonus').filter({ hasText: tag });

// BT-355: the wallet box has its H$ column only when Settings says so
test.beforeEach(async ({ request }) => {
  await request.put('/api/settings', { data: { hypoWallet: true } });
});
test.afterEach(async ({ request }) => {
  await request.put('/api/settings', { data: { hypoWallet: false } });
});

test('BT-354: claimed as hypothetical bonus, a line of its own under the H$; an H$ PP batch and a bet are paid from it', async ({ page, request, tag }) => {
  const m = await metMission(page, request, tag, 'bonus');
  await expect(m.getByTestId('mission-bonus')).toHaveText(/^H\$\s1\.000,00 bonus not yet played$/);
  await expect(page.getByTestId('bankroll-hypothetical').getByTestId('bankroll-hypo-bonus')).toHaveText(BONUS);
  await expect(page.getByTestId('bankroll').locator('[data-testid$="-total"]')).toHaveCount(3);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-354.png` });
  await page.goto('/bankroll');
  await expect(bookLine(page, tag)).toContainText(/H\$\s1\.000,00 bonus/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-354b.png` });

  // an H$ batch takes it, a real one is not offered it
  await page.goto('/pp');
  await page.getByRole('button', { name: 'New batch' }).click();
  const form = page.getByRole('form', { name: 'New batch' });
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Money').selectOption('bonus');
  await expect(form.getByLabel('Bonus from mission')).toHaveCount(0);
  await form.getByLabel('Money').selectOption('hypothetical');
  await form.getByLabel('Bonus from mission').selectOption({ index: 1 });
  await expect(form.getByLabel('Bonus', { exact: true })).toHaveValue('1000,00');
  // BT-360: with no name typed it is named after the mission's bonus, while one is picked
  const name = form.getByLabel('Batch name');
  await expect(name).toHaveAttribute('placeholder', new RegExp(`^${tag} mission bonus \\d\\d/\\d\\d$`));
  await form.getByLabel('Bonus from mission').selectOption('');
  await expect(name).toHaveAttribute('placeholder', /^Batch \d\d\/\d\d$/);
  await form.getByLabel('Bonus from mission').selectOption({ index: 1 });
  const named = await name.getAttribute('placeholder');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-354c.png` });
  await form.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
  const id = /\/pp\/([^/?]+)/.exec(page.url())![1]!;
  expect(((await (await request.get('/api/pp')).json()) as { id: string; name: string }[]).find((b) => b.id === id)!.name).toBe(named);
  const put = async (result: string) => {
    const batch = ((await (await request.get('/api/pp')).json()) as { id: string }[]).find((b) => b.id === id)!;
    const legs = [{ id: 'a', selection: `${tag} A`, odds: 3, tier: 'mm', result }];
    const tickets = [{ id: 't1', number: 1, legIds: ['a'], placed: true, stake: 400, bonus: true }];
    expect((await request.put(`/api/pp/${id}`, { data: { ...batch, legs, tickets } })).status()).toBe(200);
  };
  await put('pending');
  await page.goto('/bankroll');
  await expect(bookLine(page, tag)).toContainText(/H\$\s600,00 bonus.*H\$\s400,00 pending/);

  // a bet on it, from the form: pays without the stake
  await page.goto('/');
  const bet = page.getByRole('dialog', { name: 'New bet' });
  // a page still loading does not hear the key
  await expect(async () => {
    await page.keyboard.press('n');
    await expect(bet).toBeVisible({ timeout: 1000 });
  }).toPass();
  await bet.getByLabel('Money').selectOption('hypoBonus');
  await bet.getByLabel('Stake', { exact: true }).fill('100');
  await bet.getByLabel('Odds', { exact: true }).fill('3');
  await bet.getByLabel('Book').fill(tag);
  await bet.getByLabel('Bet text').fill(`${tag} single`);
  await expect(bet.getByTestId('balance-hint')).toContainText(/Hypothetical bonus balance at .*H\$\s600,00/);
  await bet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(bet).toBeHidden();
  await saved(page);
  const single = (await betsTagged(request, tag)).find((b) => b.betText === `${tag} single`)!;
  const row = page.locator(`[data-bet-id="${single.id}"]`);
  await page.goto(`/?sel=${single.id}`);
  await expect(row.getByTestId('on-hypo-bonus')).toBeVisible();
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await expect(row.getByTestId('profit')).toHaveText(/\+H\$\s200,00/);
  await saved(page);

  // the PP wins too: the bonus stays spent, and the mission's bonus is worth what it paid
  await put('won');
  await page.goto('/bankroll');
  await expect(bookLine(page, tag)).toContainText(/H\$\s500,00 bonus/);
  await page.goto('/missions');
  await openFinishedMissions(page);
  await expect(m.getByTestId('mission-bonus')).toContainText(/paid H\$\s800,00/);
});

test('BT-354: a mission claimed in H$ is moved to hypothetical bonus by Undo claim, edit, Claim', async ({ page, request, tag }) => {
  const m = await metMission(page, request, tag, 'hypothetical');
  const mine = async () => (await listEntries(request)).filter((e) => e.book === tag);
  expect(await mine()).toMatchObject([{ money: 'hypothetical', amount: 1000 }]);
  expect((await mine())[0]).not.toHaveProperty('hypoBonus');
  await m.getByRole('button', { name: 'Undo claim' }).click();
  await saved(page);
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const form = page.getByRole('dialog', { name: 'Edit mission' });
  await expect(form.getByLabel('Reward money')).toHaveValue('hypothetical');
  await form.getByLabel('Reward money').selectOption('bonus');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);
  expect(await mine()).toMatchObject([{ money: 'hypothetical', hypoBonus: true, amount: 1000 }]);
  await page.goto('/bankroll');
  await expect(bookLine(page, tag)).toContainText(/H\$\s1\.000,00 bonus/);
  await expect(page.getByTestId('balances-hypothetical').getByTestId('bankroll-book').filter({ hasText: tag })).toHaveCount(0);
});
