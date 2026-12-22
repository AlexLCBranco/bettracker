// BT-137: a ladder started from a won PP: the button, the filled form, the links both ways, the ladder's second figure,
// and totals and bankroll that count nothing twice.
import type { APIRequestContext, Page } from '@playwright/test';
import { betsTagged, expect, saved, test, waitingLadder } from './helpers';

type Saved = { id: string; name: string; tickets: { id: string; number: number; placed: boolean }[]; legs: { id: string; result: string }[] };
const form = (page: Page) => page.getByRole('dialog', { name: 'New bet' });
const pp = (page: Page, n: number) => page.locator(`[data-testid="ticket"][data-number="${n}"]`);
const start = (page: Page, n: number) => pp(page, n).getByTestId('pp-start-ladder');

/** PP 7 wins 1,000 from 0.50 once its last leg is won; PP 8 is the same, not placed; PP 9 is lost. */
async function make(request: APIRequestContext, tag: string, money = 'real') {
  const res = await request.post('/api/pp', {
    data: {
      name: `${tag} batch`, placedDate: '2000-01-01', book: tag, stake: 0.5, money,
      legs: [
        { id: 'a', selection: `${tag} A`, odds: 40, tier: 'mm', result: 'won' },
        { id: 'b', selection: `${tag} B`, odds: 50, tier: 'shot' },
        { id: 'c', selection: `${tag} C`, odds: 50, tier: 'shot', result: 'lost' },
      ],
      tickets: [
        { id: 't7', number: 7, legIds: ['a', 'b'], placed: true, stake: 0.5 },
        { id: 't8', number: 8, legIds: ['a', 'b'], placed: false, stake: 0.5 },
        { id: 't9', number: 9, legIds: ['a', 'c'], placed: true, stake: 0.5 },
      ],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()) as Saved;
}
const mark = async (request: APIRequestContext, id: string, leg: string, result: string) => expect((await request.patch(`/api/pp/${id}/legs/${leg}`, { data: { result } })).ok()).toBe(true);

test('BT-137: win a PP, start its ladder, lose it: both figures, the same totals as by hand, links both ways', async ({ page, request, tag }) => {
  await request.post('/api/money', { data: { money: 'real', direction: 'in', amount: 100, book: tag, date: '2000-01-01', note: tag } });
  const b = await make(request, tag);
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await expect(pp(page, 7)).toBeVisible();
  await expect(page.getByTestId('pp-start-ladder')).toHaveCount(0);

  // the last leg is won: only the won, placed PP gets the button, in rows and in cards
  await page.getByRole('tab', { name: /Legs/ }).click();
  await page.locator('[data-leg-id="b"]').getByRole('button', { name: 'Mark Won' }).click();
  await page.getByRole('tab', { name: /Tickets/ }).click();
  await expect(start(page, 7)).toBeVisible();
  await expect(page.getByTestId('pp-start-ladder')).toHaveCount(1);
  await page.getByRole('button', { name: 'Cards' }).click();
  await expect(page.locator('[data-testid="ticket-card"][data-number="7"]').getByTestId('pp-start-ladder')).toBeVisible();
  await page.getByRole('button', { name: 'Rows' }).click();

  // started: no bet, the money is out of the bankroll (100 in, 0.50 + 0.50 staked, 1,000 won and put on the ladder)
  await start(page, 7).click();
  await expect(form(page)).toHaveCount(0);
  await expect(start(page, 7)).toHaveCount(0);
  await saved(page);
  await page.goto('/');
  await page.getByTestId('bankroll').click();
  const inBook = page.getByTestId('bankroll-books-real').getByTestId('bankroll-book').filter({ hasText: tag });
  await expect(inBook).toContainText(/99,00.*1\.000,00 pending/);
  await page.keyboard.press('Escape');
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await pp(page, 7).getByTestId('pp-ladder').click();
  const waiting = waitingLadder(page, `PP 7, ${tag} batch`);
  await expect(waiting).toHaveAttribute('data-selected', 'true');

  // its first bet: the form comes filled in; cancelled, nothing is logged
  await waiting.getByRole('button', { name: 'Add first bet' }).click();
  await expect(form(page).getByTestId('balance-hint')).toContainText(/1\.099,00.*left after this bet: R\$\s99,00/);
  await expect(form(page).getByLabel('Stake')).toHaveValue('1000');
  await expect(form(page).getByLabel('Ladder')).toBeChecked();
  await expect(form(page).getByLabel('Money')).toHaveValue('real');
  await expect(form(page).getByLabel('Book')).toHaveValue(tag);
  await expect(form(page).getByLabel('Odds', { exact: true })).toHaveValue('');
  await expect(form(page).getByLabel('Selection')).toHaveValue('');
  await expect(form(page).getByTestId('from-win')).toContainText(`PP 7, ${tag} batch`);
  await form(page).getByLabel('Stake').fill('600');
  await expect(form(page).getByTestId('win-stake')).toContainText(/400,00 kept/);
  await form(page).getByLabel('Stake').fill('1200');
  await expect(form(page).getByTestId('win-stake')).toContainText(/200,00 of this stake is your own money/);
  await page.keyboard.press('Escape');
  await expect(form(page)).toHaveCount(0);
  expect(await betsTagged(request, tag)).toHaveLength(0);

  await waiting.getByRole('button', { name: 'Add first bet' }).click();
  await form(page).getByLabel('Odds', { exact: true }).fill('2');
  await form(page).getByLabel('Placed date').fill('02/01/2000');
  await form(page).getByLabel('Game date').fill('02/01/2000');
  await form(page).getByLabel('Selection').fill(`${tag} rung`);
  await form(page).getByLabel('Bet text').fill(`${tag} rung`);
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await saved(page);
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await expect(pp(page, 7).getByTestId('pp-ladder')).toBeVisible();
  await expect(start(page, 7)).toHaveCount(0);
  const [one] = await betsTagged(request, tag);
  expect(one).toMatchObject({ stake: 1000, money: 'real', book: tag, source: { kind: 'pp-win', batch: b.id, ticket: 't7' }, ladder: { taken: false } });

  // the mark opens it on the Ladders page (BT-139)
  await page.evaluate(() => localStorage.setItem('bettracker:period', 'today'));
  await page.reload();
  await pp(page, 7).getByTestId('pp-ladder').click();
  const row = page.locator(`[data-rollover-id="${one!.rolloverId}"]`);
  await expect(row).toHaveAttribute('data-selected', 'true');
  await expect(row.getByTestId('ladder-origin')).toHaveText(`Started from: PP 7, ${tag} batch · won`);
  await expect(row.getByTestId('from-the-pp')).toHaveText('From the PP: -');
  await page.locator(`[data-bet-id="${one!.id}"]`).getByRole('button', { name: 'More actions' }).click();
  await expect(page.getByRole('menuitem', { name: 'Duplicate' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Open the PP batch' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await row.getByRole('button', { name: 'Mark Lost' }).click();
  await expect(page.getByTestId('result-offer')).toHaveCount(0);
  await expect(row.getByTestId('profit')).toContainText(/-R\$\s1\.000,00/);
  await expect(row.getByTestId('from-the-pp')).toHaveText(/^From the PP: -R\$\s0,50$/);
  await saved(page);

  // in the Bets log, the remembered period widened; its totals are those of the same ladder made by hand
  await row.hover();
  await row.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Show in Bets' }).click();
  await expect(row).toHaveAttribute('data-selected', 'true');
  await page.getByLabel('Search bets').fill(`${tag} rung`);
  const net = page.getByTestId('stat-net-value');
  await expect(net).toHaveText(/-R\$\s1\.000,00/);
  // (the "of 2 bets" beside it is every bet there is)
  const counted = async () => ((await page.getByTestId('stat-wagered').textContent()) ?? '').replace(/ of .*/, '');
  expect(await counted()).toBe('1');
  const hand = await request.post('/api/bets', { data: { stake: 1000, odds: 2, result: 'lost', money: 'real', placedDate: '2000-01-02', gameDate: '2000-01-02', book: `${tag} hand`, betText: `${tag} byhand`, legs: [], rolloverId: `${tag}-hand`, ladder: { goalRungs: null, goalAmount: null, taken: false } } });
  expect(hand.status()).toBe(201);
  await page.reload();
  await page.getByLabel('Search bets').fill(`${tag} byhand`);
  await expect(net).toHaveText(/-R\$\s1\.000,00/);
  expect(await counted()).toBe('1');
  await expect(page.getByTestId('ladder-origin')).toHaveCount(0);

  // the bankroll is down the two PPs' stakes only (PP 7's and PP 9's 0.50)
  await page.getByTestId('bankroll').click();
  await expect(page.getByTestId('bankroll-books-real').getByTestId('bankroll-book').filter({ hasText: tag })).toContainText('99,00');
  await page.keyboard.press('Escape');

  // and back to the batch
  await page.getByLabel('Search bets').fill(`${tag} rung`);
  await row.getByTestId('ladder-from').click();
  await expect(page).toHaveURL(new RegExp(`/pp/${b.id}\\?tab=tickets`));
  await expect(pp(page, 7).getByTestId('pp-ladder')).toBeVisible();
});

test('BT-137: rungs carry the link; the win taken back warns; deleting the ladder frees the PP, the batch drops the link', async ({ page, request, tag }) => {
  const b = await make(request, tag, 'hypothetical');
  await mark(request, b.id, 'b', 'won');
  // real money only is shown: the mark still opens a hypothetical ladder
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bettracker:money-scope', 'real'));
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await start(page, 7).click();
  await pp(page, 7).getByTestId('pp-ladder').click();
  await waitingLadder(page, `PP 7, ${tag} batch`).getByRole('button', { name: 'Add first bet' }).click();
  await expect(form(page).getByLabel('Money')).toHaveValue('hypothetical');
  await form(page).getByLabel('Odds', { exact: true }).fill('2');
  await form(page).getByLabel('Bet text').fill(`${tag} first`);
  await form(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form(page)).toHaveCount(0);
  await saved(page);
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await pp(page, 7).getByTestId('pp-ladder').click();
  const row = page.getByTestId('rollover-row').filter({ hasText: tag });
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await row.getByTestId('next-rung').click();
  const rung = page.getByRole('dialog', { name: 'Add ladder rung' });
  await rung.getByLabel('Odds', { exact: true }).fill('2');
  await rung.getByLabel('Bet text').fill(`${tag} second`);
  await rung.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(rung).toHaveCount(0);
  await row.getByRole('button', { name: 'Mark Won' }).click();
  await row.getByTestId('take').click();
  await expect(row.getByTestId('from-the-pp')).toHaveText(/\+H\$\s3\.999,50$/);
  await saved(page);
  const made = await betsTagged(request, tag);
  expect(made.map((x) => x.source)).toEqual([{ kind: 'pp-win', batch: b.id, ticket: 't7' }, { kind: 'pp-win', batch: b.id, ticket: 't7' }].map((s) => expect.objectContaining(s)));

  // the win is taken back, then given again
  await mark(request, b.id, 'b', 'pending');
  await page.reload();
  await expect(row.getByTestId('ladder-warning')).toContainText('PP 7 is back to pending');
  await expect(row.getByTestId('from-the-pp')).toHaveCount(0);
  await expect(row.getByTestId('profit')).toContainText(/\+.*3\.000,00/);
  await mark(request, b.id, 'b', 'won');
  await page.reload();
  await expect(row.getByTestId('from-the-pp')).toBeVisible();
  await expect(row.getByTestId('ladder-warning')).toHaveCount(0);

  // deleted and undone: the link is back with it
  page.on('dialog', (d) => void d.accept());
  await row.hover();
  await row.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete ladder' }).click();
  await expect(row).toHaveCount(0);
  await saved(page);
  await page.keyboard.press('Control+z');
  await expect(row.getByTestId('ladder-from')).toHaveText(`PP 7, ${tag} batch · won`);
  await saved(page);

  // the batch deleted: the ladder stays, with no link
  await row.hover();
  await row.getByRole('button', { name: 'More ladder actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete ladder' }).click();
  await saved(page);
  await page.goto(`/pp/${b.id}?tab=tickets`);
  await expect(start(page, 7)).toBeVisible();
  for (const x of made) expect((await request.post('/api/bets/restore', { data: [x] })).status()).toBe(201);
  await request.delete(`/api/pp/${b.id}`);
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await expect(row.getByTestId('type')).toHaveText('Ladder ×2');
  await expect(row.getByTestId('ladder-origin')).toHaveCount(0);
});
