// BT-139: the Ladders page: its Log is the Bets log's ladders with a record, its second tab is the sim; the old
// addresses lead there.
import type { APIRequestContext, Page } from '@playwright/test';
import { createBet, expect, openFinished, saved, test } from './helpers';

const open = (page: Page) => page.getByTestId('ladders-open');
const finished = (page: Page) => page.getByTestId('ladders-finished');
const started = (page: Page) => page.getByTestId('ladders-started-value');
const record = async (page: Page) => (await page.getByTestId('ladders-record-value').textContent())!.split(' / ').map(Number).slice(0, 2) as [number, number];
const goal = { goalRungs: 3, goalAmount: null, taken: false };

/** A dutch at 3.00 / 3.00 with both sides won, its extra 150 free to ride. */
async function doubleWin(request: APIRequestContext, tag: string) {
  for (const side of ['one', 'two']) await createBet(request, { dutchId: `${tag}-d`, stake: 50, odds: 3, result: 'won', book: tag, legs: [{ selection: `${tag} ${side}`, odds: 3 }] });
}

test('BT-139: a ladder on both pages: won here, seen in Bets, next rung, taken, finished with the record changed, undone', async ({ page, request, tag }) => {
  const first = await createBet(request, { betText: `${tag} one`, stake: 100, odds: 2, rolloverId: `ro-${tag}`, ladder: goal });
  // one finished already, so there is a record to change
  await createBet(request, { betText: `${tag} old`, stake: 40, result: 'lost', rolloverId: `ro-${tag}-old`, ladder: { ...goal, goalRungs: null } });
  const key = `[data-rollover-id="${first.rolloverId}"]`;
  await page.goto('/');
  await page.getByLabel('Search bets').fill(`${tag} one`);
  await expect(page.locator(key).getByTestId('result')).toHaveText(/^Alive /);
  await expect(page.locator(key).getByTestId('ladder-line')).toHaveCount(0);

  await page.getByRole('navigation').getByRole('link', { name: 'Ladders' }).click();
  await expect(page).toHaveURL(/\/bets\/ladders$/);
  await expect(page.getByRole('tab', { name: 'Log' })).toHaveAttribute('aria-selected', 'true');
  const playing = open(page).locator(key);
  await expect(playing.getByTestId('ladder-line')).toHaveText(/^Win → R\$\s200,00 · Lose → dead$/);
  await expect(playing.getByTestId('ladder-goal')).toHaveText('rung 1 of 3');
  await expect(playing.getByTestId('ladder-origin')).toHaveCount(0);
  await openFinished(page, `ro-${tag}-old`);
  await expect(finished(page).locator(`[data-rollover-id="ro-${tag}-old"]`).getByTestId('ladder-line')).toHaveText(/^0 rungs climbed · R\$\s40,00 in, R\$\s0,00 out$/);
  const [won, lost] = await record(page);
  expect(lost).toBeGreaterThan(0);
  const before = await started(page).textContent();

  await playing.getByRole('button', { name: 'Mark Won' }).click();
  await expect(playing.getByTestId('result')).toHaveText(/^Alive /);
  await expect(playing.getByTestId('ladder-line')).toHaveText(/^R\$\s200,00 won, waiting for rung 2$/);
  expect(await record(page)).toEqual([won, lost]);
  await saved(page);

  // the same ladder in Bets, from its menu
  await playing.hover();
  await playing.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Show in Bets' }).click();
  await expect(page).toHaveURL(/\/bets$/);
  await expect(page.locator(key)).toHaveAttribute('data-selected', 'true');
  await expect(page.locator(key).getByTestId('result')).toHaveText(/^Alive /);
  await page.locator(key).hover();
  await page.locator(key).getByRole('button', { name: 'More ladder actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Change goal' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Show in Bets' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // the next rung by key, won by key, taken by its button
  await page.getByRole('navigation').getByRole('link', { name: 'Ladders' }).click();
  await playing.click();
  await page.keyboard.press('a');
  const form = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(form.getByLabel('Stake')).toHaveValue('200');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} two`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(playing.getByTestId('type')).toHaveText('Ladder ×2');
  await expect(playing).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('w');
  await expect(playing.getByTestId('result')).toHaveText(/^Alive /);
  await page.getByTestId('take').click();
  await expect(playing).toHaveCount(0);
  const done = finished(page).locator(key);
  await expect(done.getByTestId('result')).toHaveText('Won');
  await expect(done.getByTestId('ladder-line')).toHaveText(/^2 rungs climbed · R\$\s100,00 in, R\$\s400,00 out$/);
  await expect(done.getByTestId('profit')).toContainText(/\+R\$\s300,00/);
  expect(await record(page)).toEqual([won + 1, lost]);
  await expect(started(page)).toHaveText(before!);

  // undone here, and Bets agrees
  await page.keyboard.press('Control+z');
  await expect(playing.getByTestId('result')).toHaveText(/^Alive /);
  expect(await record(page)).toEqual([won, lost]);
  await page.keyboard.press('Control+z');
  await expect(playing.getByTestId('result')).toHaveText(/^Alive /);
  await saved(page);
  await page.getByRole('link', { name: 'Bets', exact: true }).click();
  await page.getByLabel('Search bets').fill(`${tag} one`);
  await expect(page.locator(key).getByTestId('result')).toHaveText(/^Alive /);
});

test('BT-139: a ready win is the same line on both pages; "View ladder" opens that ladder here', async ({ page, request, tag }) => {
  await doubleWin(request, tag);
  const line = page.getByTestId('ladder-ready').filter({ hasText: tag });
  await page.goto('/');
  await expect(line).toHaveCount(1);
  await page.goto('/ladders');
  await expect(line).toHaveCount(1);
  await line.getByRole('button', { name: /^No ladder/ }).click();
  await line.getByRole('button', { name: 'Keep it as a plain win' }).click();
  await expect(line).toHaveCount(0);
  await page.getByRole('link', { name: 'Bets', exact: true }).click();
  await expect(page.getByTestId('stats')).toBeVisible();
  await expect(line).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(line).toHaveCount(1);

  // started from this page; another ladder beside it
  await createBet(request, { betText: `${tag} other`, stake: 5, rolloverId: `ro-${tag}-other`, ladder: goal });
  await page.goto('/ladders');
  await line.getByRole('button', { name: /Start ladder/ }).click();
  await expect(line).toHaveCount(0);
  await page.getByTestId('ladder-waiting').filter({ hasText: new RegExp(tag, 'i') }).getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await expect(form.getByLabel('Stake')).toHaveValue('150');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} rung`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(line).toHaveCount(0);
  const row = open(page).getByTestId('rollover-row').filter({ hasText: `${tag} rung` });
  await expect(row.getByTestId('ladder-origin')).toHaveText(/^Started from: .+ dutch · both won$/);
  await saved(page);

  await row.getByTestId('ladder-from').click();
  const dutch = page.locator(`[data-dutch-id="${tag}-d"]`);
  await expect(dutch).toHaveAttribute('data-selected', 'true');
  await dutch.getByRole('button', { name: 'View ladder' }).click();
  await expect(page).toHaveURL(/\/bets\/ladders\?sel=/);
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('[data-testid="rollover-row"][data-selected]')).toHaveCount(1);

  // lost on the dutch's extra win alone: a loss at 0, under its origin
  const from = page.locator('[data-testid="ladders-from"][data-from="dutch"]');
  const cells = async () => (await from.locator('td').allTextContents()).slice(1, 4).map(Number);
  const [, playing, won] = await cells();
  const [, lost] = await record(page);
  const net = await page.getByTestId('ladders-net-value').textContent();
  await row.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(finished(page).getByTestId('rollover-row').filter({ hasText: `${tag} rung` }).getByTestId('profit')).toContainText(/R\$\s0,00/);
  expect((await record(page))[1]).toBe(lost + 1);
  expect((await cells()).slice(1)).toEqual([playing! - 1, won]);
  await expect(page.getByTestId('ladders-net-value')).toHaveText(net!);
  await saved(page);
});

test('BT-139: practice ladders stay out of the real record, side by side under "All"', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} real`, stake: 10, rolloverId: `ro-${tag}`, ladder: goal });
  await createBet(request, { betText: `${tag} paper`, stake: 70, money: 'hypothetical', result: 'won', rolloverId: `ro-${tag}-h`, ladder: { ...goal, taken: true } });
  const paper = page.locator(`[data-rollover-id="ro-${tag}-h"]`);
  await page.goto('/ladders');
  await expect(open(page).locator(`[data-rollover-id="ro-${tag}"]`)).toBeVisible();
  await expect(paper).toHaveCount(0);
  await expect(page.getByTestId('ladder-record')).toHaveCount(1);
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.reload();
  await openFinished(page, `ro-${tag}-h`);
  await expect(page.getByTestId('ladder-record')).toHaveCount(2);
  await expect(page.locator('[data-testid="ladder-record"][data-money="hypothetical"]').getByTestId('ladders-net-value')).toContainText('H$');
  await expect(page.locator('[data-testid="ladder-record"][data-money="real"]').getByTestId('ladders-net-value')).toContainText('R$');
});

test('BT-139: the old sim and Analytics addresses lead here, and the saved plan is still there', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: `ro-${tag}`, ladder: goal });
  // a plan as the old page saved it
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:ladder-sim', JSON.stringify({ start: 193, odds: 1.9, rungs: 3, target: null, money: 'real', overrides: {}, notes: { 2: 'the risky one' }, locked: [], fromLadder: null })));
  await page.goto('/ladder-sim');
  await expect(page).toHaveURL(/\/bets\/ladders\?tab=sim$/);
  await expect(page.getByRole('tab', { name: 'Sim' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('193');
  await expect(page.getByLabel('Note rung 2', { exact: true })).toHaveValue('the risky one');
  await expect(page.getByTestId('ladder-log')).toHaveCount(0);

  // the tabs change the address, and the plan outlives them
  await page.getByRole('tab', { name: 'Log' }).click();
  await expect(page).toHaveURL(/\/bets\/ladders$/);
  await expect(page.getByTestId('ladder-log')).toBeVisible();
  await page.getByRole('tab', { name: 'Sim' }).click();
  await expect(page.getByLabel('Start', { exact: true })).toHaveValue('193');

  await page.goto('/analytics?tab=ladders');
  await expect(page).toHaveURL(/\/bets\/ladders$/);
  await expect(page.getByTestId('ladder-report')).toBeVisible();

  // a ladder in the old address, and "Open in sim" from its row here
  await page.goto(`/ladder-sim?ladder=ro-${tag}`);
  await expect(page.getByTestId('from-ladder')).toContainText('1 placed rung is locked');
  await expect(page).toHaveURL(/\/bets\/ladders\?tab=sim$/);
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('tab', { name: 'Log' }).click();
  const row = open(page).locator(`[data-rollover-id="ro-${tag}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Open in sim' }).click();
  await expect(page.getByTestId('from-ladder')).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
});

test('BT-139: with no ladders, one line on what starts one and a button to the Sim', async ({ page }) => {
  // an empty log, whatever the database holds
  await page.route(/\/bets\/api\/bets$/, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.continue()));
  await page.goto('/ladders');
  await expect(page.getByTestId('ladders-empty')).toContainText('No ladders yet. Press New ladder: start from a win or from any amount.');
  await expect(page.getByTestId('ladder-report')).toHaveCount(0);
  await page.getByRole('button', { name: 'Plan one in the Sim' }).click();
  await expect(page).toHaveURL(/\/ladders\?tab=sim$/);
  await expect(page.getByTestId('ladder-sim')).toBeVisible();
});
