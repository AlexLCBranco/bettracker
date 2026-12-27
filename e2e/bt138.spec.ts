// BT-138: a ladder from a double dutch win, its money in the totals, the links both ways, and the "Ladder ready" lines.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, rowMenu, saved, test, waitingLadder } from './helpers';

const form = (page: Page) => page.getByRole('dialog', { name: 'New bet' });
const line = (page: Page, tag: string) => page.getByTestId('ladder-ready').filter({ hasText: tag });

/** 100 on a 1.50 dutch: 50 on each of two splits at 3.00. */
async function dutch(request: APIRequestContext, tag: string, over: Record<string, unknown> = {}) {
  for (const side of ['one', 'two']) await createBet(request, { dutchId: `${tag}-d`, stake: 50, odds: 3, book: tag, legs: [{ selection: `${tag} ${side}`, odds: 3 }], ...over });
}

test('BT-138: both sides win: the line, the ladder from it, +50 with "View ladder", the links, and +50 in the totals once it loses', async ({ page, request, tag }) => {
  await dutch(request, tag);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-dutch-id="${tag}-d"]`);
  await expect(row).toBeVisible();
  await expect(line(page, tag)).toHaveCount(0);

  await rowMenu(row, 'All won');
  await expect(row.getByTestId('profit')).toContainText(/\+R\$\s200,00/);
  await expect(line(page, tag)).toContainText(/Ladder ready: R\$\s150,00 from /);
  await expect(line(page, tag).getByTestId('ladder-ready-hypo')).toHaveCount(0);

  // the dutch's own button starts it: no form, the money is off the dutch and in the ladder at once; undo gives it back
  await row.hover();
  await row.getByTestId('dutch-start-ladder').click();
  await expect(form(page)).toHaveCount(0);
  await expect(row.getByTestId('profit')).toContainText(/\+R\$\s50,00/);
  await expect(row.getByTestId('dutch-ladder')).toHaveText(/split's win went to a ladder: R\$\s150,00 · View ladder$/);
  await expect(row.getByTestId('dutch-start-ladder')).toHaveCount(0);
  await expect(line(page, tag)).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('profit')).toContainText(/\+R\$\s200,00/);
  await expect(line(page, tag)).toHaveCount(1);
  await row.hover();
  await row.getByRole('button', { name: 'More dutch actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Start ladder' })).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await betsTagged(request, tag)).toHaveLength(2);

  await line(page, tag).getByRole('button', { name: /Start ladder/ }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await saved(page);
  expect(await betsTagged(request, tag)).toHaveLength(2);
  await row.getByRole('button', { name: 'View ladder' }).click();
  const waiting = waitingLadder(page, new RegExp(`${tag} one`, 'i'));
  await expect(waiting).toHaveAttribute('data-selected', 'true');
  await expect(waiting).toContainText(/R\$\s150,00/);
  // the Bets page has it under Open, whatever the period (other ladders can be in it too)
  await page.goto('/');
  const inLadders = page.getByTestId('in-ladders').filter({ hasText: 'R$' });
  await expect(inLadders).toContainText(/in ladders/);
  const amounts = inLadders.locator('b');
  const said = await amounts.allTextContents();
  // Analytics says the same, also for a period with nothing in it
  await page.goto('/analytics');
  await expect(amounts).toHaveText(said);
  await page.getByRole('button', { name: 'Today', exact: true }).or(page.getByRole('radio', { name: 'Today', exact: true })).first().click();
  await expect(amounts).toHaveText(said);
  await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: 'All', exact: true }).click();
  await inLadders.click();
  await expect(page).toHaveURL(/\/ladders$/);
  await waiting.getByRole('button', { name: 'Add first bet' }).click();
  await expect(form(page).getByLabel('Stake')).toHaveValue('150');
  await expect(form(page).getByLabel('Ladder')).toBeChecked();
  await expect(form(page).getByLabel('Book')).toHaveValue(tag);
  await expect(form(page).getByLabel('Money')).toHaveValue('real');
  await expect(form(page).getByTestId('win-stake')).toHaveText(/^R\$\s150,00 rides, R\$\s150,00 kept from the dutch\.$/);
  await form(page).getByLabel('Odds', { exact: true }).fill('2');
  await form(page).getByLabel('Placed date').fill('02/01/2000');
  await form(page).getByLabel('Game date').fill('02/01/2000');
  await form(page).getByLabel('Bet text').fill(`${tag} rung`);
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await saved(page);
  await expect(line(page, tag)).toHaveCount(0);
  await expect(waiting).toHaveCount(0);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const rung = (await betsTagged(request, tag)).find((b) => b.rolloverId)!;
  expect(rung).toMatchObject({ stake: 150, source: { kind: 'dutch-win', dutch: `${tag}-d` } });

  await expect(row.getByTestId('profit')).toContainText(/\+R\$\s50,00/);
  await expect(row.getByTestId('dutch-ladder')).toHaveText(/^(First|Second) split's win went to a ladder: R\$\s150,00 · View ladder$/);
  await expect(page.getByTestId('to-ladder')).toHaveCount(1);
  await expect(row.getByTestId('dutch-start-ladder')).toHaveCount(0);
  await expect(page.getByTestId('stat-net-value')).toHaveText(/\+R\$\s50,00/);
  await expect(page.getByTestId('stat-open-amount')).toHaveText(/R\$\s150,00/);

  // "View ladder" opens it on the Ladders page (BT-139); "from <dutch>" works from there and inside the log, past a
  // filter that hides the dutch
  const ladder = page.locator(`[data-rollover-id="${rung.rolloverId}"]`);
  await row.getByRole('button', { name: 'View ladder' }).click();
  await expect(page).toHaveURL(/\/ladders\?sel=/);
  await expect(ladder).toHaveAttribute('data-selected', 'true');
  await ladder.getByTestId('ladder-from').click();
  await expect(row).toHaveAttribute('data-selected', 'true');
  for (let i = 0; i < 2; i++) {
    await page.getByLabel('Search bets').fill(`${tag} rung`);
    await expect(row).toHaveCount(0);
    await ladder.getByTestId('ladder-from').click();
    await expect(row).toHaveAttribute('data-selected', 'true');
  }

  // lost: a ladder death at 0, in no win rate (BT-251), the totals read +50
  await page.getByLabel('Search bets').fill(tag);
  await ladder.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(ladder.getByTestId('result')).toHaveText('Dead');
  await expect(ladder.getByTestId('profit')).toContainText(/R\$\s0,00/);
  await expect(page.getByTestId('stat-net-value')).toHaveText(/\+R\$\s50,00/);
  await expect(page.getByTestId('stat-wagered-value')).toHaveText(/R\$\s100,00/);
  await expect(page.getByTestId('stat-winrate-value')).toHaveText(/^100/);
  await expect(page.getByTestId('stat-winrate').getByTestId('ladder-ends')).toHaveText('1 ladder death');
  await saved(page);

  // the ladder deleted: the dutch has its full win and its line again
  page.on('dialog', (d) => void d.accept());
  await ladder.hover();
  await ladder.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete ladder' }).click();
  await expect(line(page, tag)).toHaveCount(1);
  await expect(row.getByTestId('profit')).toContainText(/\+R\$\s200,00/);
  await saved(page);
});

test('BT-138: one winner shows nothing; a hypothetical double win is marked, and a result taken back removes its line', async ({ page, request, tag }) => {
  await dutch(request, tag, { money: 'hypothetical' });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'both'));
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-dutch-id="${tag}-d"]`);
  await rowMenu(row, `Only ${tag} one won`);
  await expect(row.getByTestId('result')).toHaveText('Won');
  await expect(line(page, tag)).toHaveCount(0);
  await row.hover();
  await expect(row.getByTestId('dutch-start-ladder')).toHaveCount(0);
  // only in its menu
  await row.getByRole('button', { name: 'More dutch actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Start ladder' })).toBeVisible();
  await page.keyboard.press('Escape');
  await saved(page);

  const lost = (await betsTagged(request, tag)).find((b) => b.result === 'lost')!;
  const mark = async (result: string) => expect((await request.patch(`/api/bets/${lost.id}`, { data: { result } })).ok()).toBe(true);
  await mark('won');
  await page.reload();
  await expect(line(page, tag).getByTestId('ladder-ready-hypo')).toBeVisible();
  await expect(line(page, tag)).toContainText('H$');
  await mark('lost');
  await page.reload();
  await expect(page.getByTestId('stats')).toBeVisible();
  await expect(line(page, tag)).toHaveCount(0);
});

test("BT-138: a PP's line dismissed stays away after a reload, its button stays, and undo brings the line back", async ({ page, request, tag }) => {
  const res = await request.post('/api/pp', {
    data: { name: `${tag} batch`, placedDate: '2000-01-01', book: tag, stake: 0.5, money: 'real', legs: [{ id: 'a', selection: `${tag} A`, odds: 2000, tier: 'mm', result: 'won' }], tickets: [{ id: 't7', number: 7, legIds: ['a'], placed: true, stake: 0.5 }, { id: 't8', number: 8, legIds: ['a'], placed: false, stake: 0.5 }] },
  });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  await page.goto('/');
  await expect(line(page, tag)).toHaveCount(1);
  await expect(line(page, tag)).toContainText(new RegExp(`Ladder ready: R\\$\\s1\\.000,00 from PP 7, ${tag} batch`));

  await line(page, tag).getByRole('button', { name: /Dismiss/ }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await expect(line(page, tag)).toHaveCount(1);
  await saved(page);

  await line(page, tag).getByRole('button', { name: /Dismiss/ }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('stats')).toBeVisible();
  await expect(line(page, tag)).toHaveCount(0);
  await page.goto(`/pp/${id}?tab=tickets`);
  await expect(page.locator('[data-testid="ticket"][data-number="7"]').getByTestId('pp-start-ladder')).toBeVisible();
});
