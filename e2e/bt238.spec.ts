// BT-238: both sides of a ticked dutch under 1.80 win: its normal win is banked by itself, and the extra waits, with its
// ladder offer, until he says what to do with it.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, createBet, expect, rowMenu, saved, test, waitingLadder } from './helpers';

const line = (page: Page, text: string) => page.getByTestId('ladder-ready').filter({ hasText: text });
/** 100 on two splits at 3.10, combined 1.55: one side pays 155. */
async function dutch(request: APIRequestContext, tag: string, id: string, over: Record<string, unknown> = {}) {
  for (const side of ['one', 'two']) await createBet(request, { dutchId: `${tag}-${id}`, stake: 50, odds: 3.1, book: tag, bankOnWin: true, betText: `${tag} ${id} ${side}`, legs: [{ selection: `${tag} ${id} ${side}`, odds: 3.1 }], ...over });
}
const open = async (page: Page, tag: string) => {
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
};
const win = async (page: Page, tag: string, id: string) => {
  await rowMenu(page.locator(`[data-dutch-id="${tag}-${id}"]`), 'All won');
  await saved(page);
};
const ofDutch = async (request: APIRequestContext, tag: string, id: string) => (await betsTagged(request, tag)).filter((b) => b.dutchId === `${tag}-${id}`);
const banked = async (request: APIRequestContext, tag: string, id: string) => (await ofDutch(request, tag, id)).filter((b) => b.banked);
const no = (page: Page, text: string) => line(page, text).getByRole('button', { name: /^No ladder/ }).click();

test('a double: one banked entry and the offer; No asks, closing it leaves the offer, "Bank it" banks the extra', async ({ page, request, tag }, info) => {
  await dutch(request, tag, 'a');
  await open(page, tag);
  await win(page, tag, 'a');
  expect(await banked(request, tag, 'a')).toHaveLength(1);
  await expect(line(page, tag)).toContainText(/Ladder ready: R\$\s155,00 from /);
  await page.goto('/?tab=banked');
  await page.getByLabel('Search bets').fill(tag);
  await expect(page.getByTestId('rollover-row')).toHaveCount(1);
  await expect(page.getByTestId('rollover-row').getByTestId('shot-line')).toContainText(/Banked R\$\s155,00 @ 1\.55/);

  await no(page, tag);
  const answers = line(page, tag).getByTestId('extra-answers');
  await expect(answers.getByRole('button')).toHaveText(['Bank it', 'Add it to a ladder', 'Keep it as a plain win']);
  await page.screenshot({ path: info.outputPath('question.png') });
  await page.keyboard.press('Escape');
  await expect(answers).toHaveCount(0);
  await expect(line(page, tag)).toHaveCount(1);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await expect(line(page, tag)).toHaveCount(1);

  await no(page, tag);
  await answers.getByRole('button', { name: 'Bank it' }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await expect(page.getByTestId('rollover-row')).toHaveCount(2);
  await saved(page);
  expect(await banked(request, tag, 'a')).toHaveLength(2);
  // undone: the extra waits for an answer again, the normal win stays banked
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click();
  await expect(line(page, tag)).toHaveCount(1);
  await saved(page);
  expect(await banked(request, tag, 'a')).toHaveLength(1);

  // the extra's side changed to lost: no offer, the one-win case
  const extra = (await ofDutch(request, tag, 'a')).find((b) => !b.banked)!;
  expect((await request.patch(`/api/bets/${extra.id}`, { data: { result: 'lost' } })).ok()).toBe(true);
  await page.reload();
  await expect(page.getByTestId('rollover-row').first()).toBeVisible();
  await expect(line(page, tag)).toHaveCount(0);
  expect(await banked(request, tag, 'a')).toHaveLength(1);
});

test('two doubles: two offers; one starts a ladder, the other goes into it or stays a plain win', async ({ page, request, tag }) => {
  await dutch(request, tag, 'a');
  await dutch(request, tag, 'b');
  await open(page, tag);
  await win(page, tag, 'a');
  await win(page, tag, 'b');
  await expect(line(page, tag)).toHaveCount(2);
  expect([(await banked(request, tag, 'a')).length, (await banked(request, tag, 'b')).length]).toEqual([1, 1]);

  // each its own: the first starts a ladder, the second still waits
  await line(page, `${tag} a`).getByRole('button', { name: /^Start ladder/ }).click();
  await expect(line(page, tag)).toHaveCount(1);
  await no(page, `${tag} b`);
  await page.getByRole('button', { name: 'Add it to a ladder' }).click();
  await page.getByTestId('extra-waiting').filter({ hasText: `${tag} a` }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await saved(page);
  await page.goto('/ladders');
  await expect(waitingLadder(page, tag)).toHaveCount(1);
  await expect(waitingLadder(page, tag)).toContainText(/R\$\s310,00/);
  await page.goBack();

  // the whole of it undone in one step, then into a ladder that is playing
  await page.keyboard.press('Control+z');
  await page.goto('/ladders');
  await waitingLadder(page, tag).getByRole('button', { name: 'Cancel ladder' }).click();
  await createBet(request, { betText: `${tag} rung`, stake: 100, odds: 2, money: 'real', rolloverId: `ro-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.reload();
  await expect(line(page, tag)).toHaveCount(2);
  await no(page, `${tag} b`);
  await page.getByRole('button', { name: 'Add it to a ladder' }).click();
  await page.getByTestId('extra-ladder').filter({ hasText: `${tag} rung` }).click();
  await expect(line(page, tag)).toHaveCount(1);
  await expect(page.getByTestId('ladder-added')).toContainText(/\+ R\$\s155,00/);

  // and the first one stays a plain win, also after a reload
  await no(page, `${tag} a`);
  await page.getByRole('button', { name: 'Keep it as a plain win' }).click();
  await expect(line(page, tag)).toHaveCount(0);
  await saved(page);
  await page.reload();
  await expect(page.getByTestId('ladder-added')).toBeVisible();
  await expect(line(page, tag)).toHaveCount(0);
  expect(await banked(request, tag, 'a')).toHaveLength(1);
});
