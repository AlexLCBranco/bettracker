// BT-312: a hypothetical mission: only bets made for it count, and they are on its card, never in the bet log.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, newMission, saved, test, viewMenu } from './helpers';
import { listEntries } from './cleanup';

const hypoMission = (page: Page, tag: string, target: string) =>
  newMission(page, tag, target, async (form) => {
    await form.getByLabel('Bets that count').selectOption('hypothetical');
    // BT-354: in hypothetical bonus unless told; here in H$ cash
    await form.getByLabel('Reward money').selectOption('hypothetical');
    await form.getByLabel('Minimum total odds').fill('1.5');
  });
const header = async (page: Page) => [await page.getByTestId('net-boxes').innerText(), await page.getByTestId('stats').innerText()];

test('BT-312: a bet saved "For mission…" leaves the Bets page as it was, fills the card, and is won and claimed there in H$', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} plain`, book: tag, stake: 70, money: 'hypothetical', placedDate: '2000-01-02', gameDate: '2000-01-02' });
  const m = await hypoMission(page, tag, '100');
  // the rule alone never counts an H$ bet
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s0,00 of H\$\s100,00/);

  await page.goto('/');
  await (await viewMenu(page)).getByRole('radio', { name: 'Hypothetical H$' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('stats')).toBeVisible();
  // the bets are loaded, or the figures read are the empty page's
  await expect(page.getByTestId("bet-row")).toHaveCount(1);
  const before = await header(page);

  await page.keyboard.press('n');
  const form = page.getByRole('dialog', { name: 'New bet' });
  // only in the money it counts
  await form.getByLabel('Money').selectOption('real');
  await expect(form.getByLabel('For mission')).toHaveCount(0);
  await form.getByLabel('Money').selectOption('hypothetical');
  await form.getByLabel('Stake', { exact: true }).fill('100');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('Bet text').fill(`${tag} made`);
  await form.getByLabel('For mission').selectOption({ label: `${tag} · ${tag} mission` });
  await expect(form.getByTestId('for-mission-apart')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-312.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  await expect(page.getByTestId('bet-row')).toHaveCount(1);
  await expect(page.getByTestId('bet-row')).toContainText(`${tag} plain`);
  expect(await header(page)).toEqual(before);
  await page.reload();
  await expect(page.getByTestId('stats')).toBeVisible();
  await expect.poll(() => header(page)).toEqual(before);

  await page.goto('/missions');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s100,00 of H\$\s100,00/);
  const row = m.getByTestId('mission-bet').filter({ hasText: `${tag} made` });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-312b.png` });
  await row.getByRole('button', { name: /^Won/ }).click();
  await expect(row.getByTestId('mission-bet-result')).toContainText(/Won \+H\$\s100,00/);
  await saved(page);
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  const had = new Set((await listEntries(request)).map((e) => e.id));
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Claimed' })).toBeVisible();
  await saved(page);
  const fresh = (await listEntries(request)).filter((e) => !had.has(e.id));
  expect(fresh).toMatchObject([{ money: 'hypothetical', direction: 'in', amount: 25 }]);
});

test('BT-312: put on by hand, taken off again, one that breaks a condition, and deleting the mission asks about its bets', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-02', gameDate: '2000-01-02', money: 'hypothetical', book: tag };
  const good = await createBet(request, { betText: `${tag} good`, stake: 30, ...day });
  const short = await createBet(request, { betText: `${tag} short`, stake: 20, ...day, odds: 1.2 });
  const m = await hypoMission(page, tag, '100');
  const add = async (id: string, answer: string) => {
    await m.getByLabel('Bet to add by hand').selectOption(id);
    await m.getByRole('button', { name: 'Add', exact: true }).click();
    await m.getByTestId('mission-ask-log').getByRole('button', { name: answer }).click();
    await saved(page);
  };
  const sourceOf = async (id: string) => (await betsTagged(request, tag)).find((b) => b.id === id)?.source ?? null;

  await add(good.id, 'No, keep it there too');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s30,00 of/);
  await expect(m.getByTestId('mission-bet')).toContainText('in the bet log too');
  expect(await sourceOf(good.id)).toBeNull();
  const menu = async (text: string, item: string) => {
    await m.locator('li').filter({ hasText: text }).getByRole('button', { name: 'More bet actions' }).click();
    await page.getByRole('menuitem', { name: item, exact: true }).click();
    await saved(page);
  };
  await menu(`${tag} good`, 'Not for this mission');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s0,00 of/);

  await add(good.id, 'Yes');
  await add(short.id, 'Yes');
  await expect(m.getByTestId('mission-progress')).toContainText(/H\$\s30,00 of/);
  await expect(m.getByTestId('mission-bet-broken')).toContainText('Does not count: under odds 1.50');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-312c.png` });
  expect((await sourceOf(good.id))?.kind).toBe('mission');
  const day2 = async () => JSON.stringify(await (await request.get('/api/cards?date=2000-01-02&money=both')).json());
  expect(await day2()).not.toContain(good.id);

  // back in the log
  await menu(`${tag} short`, 'Not for this mission');
  await expect(m.getByTestId('mission-bet-broken')).toHaveCount(0);
  expect(await sourceOf(short.id)).toBeNull();
  expect(await day2()).toContain(short.id);

  // the mission deleted, its bet is an ordinary one again; undone, it is apart again
  await m.getByRole('button', { name: 'Delete mission' }).click();
  const ask = m.getByTestId('mission-ask-delete');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-312d.png` });
  await ask.getByRole('button', { name: 'Back in the log' }).click();
  await expect(m).toHaveCount(0);
  await saved(page);
  expect(await day2()).toContain(good.id);
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(m.getByTestId('mission-bet')).toHaveCount(1);
  await saved(page);
  expect(await day2()).not.toContain(good.id);

  await m.getByRole('button', { name: 'Delete mission' }).click();
  await ask.getByRole('button', { name: 'Delete with it' }).click();
  await expect(m).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag)).map((b) => b.id)).toEqual([short.id]);
});
