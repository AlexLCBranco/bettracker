// BT-352: logged bets and dutches put on an H$ mission from its card, and a dutch logged for one.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, newMission, saved, test, viewMenu } from './helpers';

const hypoMission = (page: Page, tag: string, target: string) => newMission(page, tag, target, async (form) => void (await form.getByLabel('Bets that count').selectOption('hypothetical')));

test('BT-352: two solos and two dutches from the log fill a mission with 500 each, settled, in one undo step', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-02', gameDate: '2000-01-02', money: 'hypothetical', book: tag };
  for (const n of ['one', 'two']) await createBet(request, { betText: `${tag} solo ${n}`, stake: 1000, result: 'won', ...day });
  for (const [d, first] of [['x', 'won'], ['y', 'lost']]) {
    await createBet(request, { betText: `${tag} ${d}1`, stake: 700, odds: 2.6, result: first, dutchId: `${tag}-${d}`, ...day });
    await createBet(request, { betText: `${tag} ${d}2`, stake: 300, odds: 6, result: 'lost', dutchId: `${tag}-${d}`, ...day });
  }
  const before = await betsTagged(request, tag);
  const m = await hypoMission(page, tag, '2000');
  await m.getByRole('button', { name: 'Add logged bets…' }).click();
  const box = page.getByRole('dialog', { name: 'Add logged bets' });
  await expect(box.getByRole('button', { name: 'Add to the mission' })).toBeDisabled();
  await box.getByLabel('Search logged bets').fill(tag);
  const rows = box.getByTestId('mission-copy-row');
  await expect(rows).toHaveCount(4);
  for (let i = 0; i < 4; i++) await rows.nth(i).getByRole('checkbox').check();
  await expect(box.getByTestId('mission-copy-sum')).toContainText(/H\$\s4\.000,00 ticked · the mission needs H\$\s2\.000,00/);
  await box.getByRole('button', { name: 'Share it evenly' }).click();
  await expect(rows.first().getByLabel(/^Stake of/)).toHaveValue('500');
  await expect(box.getByTestId('mission-copy-sum')).toContainText(/H\$\s2\.000,00 ticked/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-352.png` });
  await box.getByRole('button', { name: 'Add to the mission' }).click();
  await expect(box).toBeHidden();
  await saved(page);
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s2\.000,00 of H\$\s2\.000,00/);
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(m.getByRole('button', { name: 'Claim', exact: true })).toBeVisible();
  await expect(m.getByTestId('mission-bet-result')).toHaveCount(6);
  const after = await betsTagged(request, tag);
  expect(after).toHaveLength(12);
  for (const b of before) expect(after.find((x) => x.id === b.id)).toEqual(b);
  await page.keyboard.press('Control+z');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s0,00 of/);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(6);
});

test('BT-352: a dutch logged "For mission…" is on the card with both splits, and not on the Bets page', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-02', gameDate: '2000-01-02', money: 'hypothetical', book: tag };
  for (const [n, odds] of [['a', 2.6], ['b', 6]] as const) await createBet(request, { betText: `${tag} ${n}`, stake: 50, odds, dutchId: `${tag}-d`, ...day, legs: [{ sport: 'Tennis', game: '', market: 'Moneyline', selection: `${tag} ${n}` }] });
  const m = await hypoMission(page, tag, '500');
  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Hypothetical H$' }).click();
  await page.keyboard.press('Escape');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByTestId('dutch-row').locator('[data-col=profit]').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Duplicate dutch' }).click();
  const form = page.getByRole('dialog', { name: 'Log dutch' });
  await form.getByLabel('Total stake').fill('500');
  await form.getByLabel('For mission').selectOption({ label: `${tag} · ${tag} mission` });
  await expect(form.getByTestId('for-mission-apart')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-352b.png` });
  await form.getByRole('button', { name: 'Log 2 bets' }).click();
  await expect(form).toBeHidden();
  await saved(page);
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);
  const made = (await betsTagged(request, tag)).filter((b) => b.source?.kind === 'mission');
  expect(made.map((b) => b.stake).reduce((s, x) => s + x, 0)).toBeCloseTo(500);
  expect(made.map((b) => !!b.bankOnWin)).toEqual([false, false]);
  await page.goto('/missions');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s500,00 of H\$\s500,00/);
  await expect(m.getByTestId('mission-bet')).toHaveCount(2);
});
