// BT-174: the Settings page. "Bank a win under 1.80 by itself" starts every new bet's tick on; the other switches are
// the same ones the pages use.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const openSettings = async (page: Page) => {
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible();
};
const toBets = (page: Page) => page.getByRole('navigation').getByRole('link', { name: 'Bets', exact: true }).click();

test.afterEach(async ({ request }) => {
  await request.put('/api/settings', { data: { bankWins: false } });
});

test('BT-174: ticked, a 1.60 bet is banked when it wins; unticked, the next one is not', async ({ page, request, tag }) => {
  await page.goto('/settings');
  const setting = page.getByRole('checkbox', { name: 'Bank a win under 1.80 by itself' });
  await expect(setting).not.toBeChecked();
  await setting.check();
  await saved(page);
  await page.reload();
  await expect(setting).toBeChecked();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-settings.png`, fullPage: true });

  const quick = page.getByTestId('quick-add');
  const add = async (line: string) => {
    await quick.fill(line);
    await quick.press('Enter');
    await expect(quick).toHaveValue('');
    await saved(page);
  };
  const bet = async (text: string) => (await betsTagged(request, tag)).find((b) => b.betText === `${tag} ${text}`)!;
  const quickTick = page.locator('form').filter({ has: quick }).getByRole('checkbox', { name: 'Bank it if it wins' });

  await toBets(page);
  await page.getByLabel('Search bets').fill(tag);
  if (process.env.SHOT)
    for (const width of [1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: `${process.env.SHOT}-bar-${width}.png`, clip: { x: 0, y: 0, width, height: 300 } });
    }
  await add(`100 @1.6 ${tag} on`);
  expect((await bet('on')).bankOnWin).toBe(true);
  await page.getByTestId('bet-row').filter({ hasText: `${tag} on` }).getByRole('button', { name: 'Mark Won' }).click();
  await expect.poll(async () => (await bet('on')).banked).toBe(true);

  // shot odds and bonus money never carry it, and one bet can be unticked: the next one starts ticked again
  await add(`100 @2 ${tag} shot`);
  await quick.fill(`100 @1.6 ${tag} byhand`);
  await quickTick.uncheck();
  await quick.press('Enter');
  await expect(quick).toHaveValue('');
  await saved(page);
  for (const x of ['shot', 'byhand']) expect((await bet(x)).bankOnWin, x).toBe(false);
  await expect(quickTick).toBeChecked();

  // the full form starts ticked too
  await page.getByRole('button', { name: 'Full form' }).click();
  const dialog = page.getByRole('dialog', { name: 'New bet' });
  await dialog.getByLabel('Odds', { exact: true }).fill('1.6');
  await expect(dialog.getByRole('checkbox', { name: 'Bank it if it wins' })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await add(`B$100 @1.6 ${tag} bonus`);
  expect((await bet('bonus')).bankOnWin).toBe(false);

  await openSettings(page);
  await setting.uncheck();
  await saved(page);
  await toBets(page);
  await page.getByLabel('Search bets').fill(tag);
  await add(`R$100 @1.6 ${tag} off`);
  await page.getByTestId('bet-row').filter({ hasText: `${tag} off` }).getByRole('button', { name: 'Mark Won' }).click();
  await expect.poll(async () => (await bet('off')).result).toBe('won');
  await saved(page);
  expect((await bet('off')).banked).toBe(false);
  // the one made while it was on is as it was
  expect((await bet('on')).banked).toBe(true);
});

test('BT-174: a new dutch under 1.80 starts ticked', async ({ page, request, tag }) => {
  await request.put('/api/settings', { data: { bankWins: true } });
  for (const n of ['a', 'b']) await createBet(request, { betText: `${tag} ${n}`, odds: 3, stake: 50, dutchId: `dutch-${tag}` });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.getByTestId('dutch-row').filter({ hasText: tag });
  await row.locator('[data-col=profit]').click({ button: 'right' });
  await page.getByRole('menu').getByRole('menuitem', { name: 'Duplicate dutch' }).click();
  await expect(page.getByRole('checkbox', { name: 'Bank it if only one wins' })).toBeChecked();
});

test('BT-174: the Bets page starts with what Settings says, and each switch is the page’s own', async ({ page, tag }) => {
  void tag;
  await page.goto('/');
  await openSettings(page);
  for (const name of ['Descriptions', 'Hide legs', 'Show total swing']) {
    await expect(page.getByRole('checkbox', { name })).not.toBeChecked();
    await page.getByRole('checkbox', { name }).check();
  }
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: '30d' }).click();
  await page.getByRole('radio', { name: 'Percent' }).click();
  expect(await page.evaluate(() => localStorage.getItem('bettracker:cashout-mode'))).toBe('percent');
  await toBets(page);
  for (const name of ['Descriptions', 'Hide legs', 'Show total swing']) await expect(page.getByRole('checkbox', { name })).toBeChecked();
  await expect(page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: '30d' })).toBeChecked();
  // changed on the page: Settings follows the ones the page remembers; the swing stays as Settings has it
  for (const name of ['Descriptions', 'Hide legs', 'Show total swing']) await page.getByRole('checkbox', { name }).uncheck();
  await openSettings(page);
  await expect(page.getByRole('checkbox', { name: 'Descriptions' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Hide legs' })).not.toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Show total swing' })).toBeChecked();
});
