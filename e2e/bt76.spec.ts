// BT-76: missions. Create one → a matching bet moves its progress → bets go on and off by hand → done → Claim puts
// the bonus into the bankroll once → undo takes it out; the Bets row's mark and the top bar's "ending soon" count.
import type { APIRequestContext, Page } from '@playwright/test';
import { createBet, expect, openFinishedMissions, saved, test, viewMenu } from './helpers';

/** The app's "today" in the browser's time zone (America/Sao_Paulo; the day starts at 05:00, src/lib/dates.ts). */
const appToday = () => new Date(Date.now() - 5 * 3_600_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

const card = (page: Page, tag: string) => page.getByTestId('mission').filter({ hasText: tag });
const rewards = async (request: APIRequestContext, tag: string) => ((await (await request.get('/api/money')).json()) as { book: string; money: string; amount: number; note: string }[]).filter((e) => e.book === tag);

test('BT-76: a mission fills from matching bets, is claimed once into the bankroll, and the claim can be undone', async ({ page, request, tag }) => {
  await page.goto('/missions');
  await page.getByRole('button', { name: 'New mission' }).click();
  const form = page.getByRole('dialog', { name: 'New mission' });
  await form.getByLabel('Book').fill(tag);
  await form.getByLabel('What to do').fill(`${tag} bet 100 for a bonus`);
  await form.getByLabel('Target', { exact: true }).fill('100');
  await form.getByLabel('Start').fill('01/01/2000');
  await form.getByLabel('End').fill('31/12/2099');
  await form.getByLabel('Reward', { exact: true }).fill('20');
  await expect(form.getByLabel('Reward money')).toHaveValue('bonus');
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  const m = card(page, tag);
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s0,00 of R\$\s100,00/);
  await saved(page);

  // a matching bet (real money, that book, inside the dates) moves it; a bonus bet and another book's bet do not
  const first = await createBet(request, { betText: `${tag} first`, book: tag, placedDate: '2000-01-02', gameDate: '2000-01-02', stake: 60, odds: 2 });
  const bonus = await createBet(request, { betText: `${tag} bonus bet`, book: tag, placedDate: '2000-01-02', gameDate: '2000-01-02', stake: 500, odds: 2, money: 'bonus' });
  await createBet(request, { betText: `${tag} elsewhere`, book: `${tag}-other`, placedDate: '2000-01-02', gameDate: '2000-01-02', stake: 500, odds: 2 });
  await page.goto('/missions');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s60,00 of R\$\s100,00/);
  await expect(m.getByTestId('mission-progress')).toContainText('days left');

  // by hand: take the bet off, put it back, add the bonus bet, take it off again
  await m.getByTestId('mission-bets-toggle').click();
  await expect(m.getByTestId('mission-bet')).toHaveCount(1);
  await m.getByTestId('mission-bet').getByRole('button', { name: 'take off' }).click();
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s0,00 of/);
  await m.getByTestId('mission-bet-removed').getByRole('button', { name: 'put back' }).click();
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s60,00 of/);
  await m.getByLabel('Bet to add by hand').selectOption(bonus.id);
  await m.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s560,00 of/);
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await m.getByTestId('mission-bet').filter({ hasText: 'bonus bet' }).getByRole('button', { name: 'take off' }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Active');
  await saved(page);

  // the Bets row of a bet that counts toward the active mission carries the mark; the bonus bet does not
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await (await viewMenu(page)).getByRole('radio', { name: 'All' }).click();
  await page.keyboard.press('Escape');
  const mark = page.locator(`[data-bet-id="${first.id}"]`).getByTestId('mission-mark');
  await expect(mark).toHaveAttribute('title', new RegExp(`${tag} bet 100 for a bonus`));
  await expect(page.locator(`[data-bet-id="${bonus.id}"]`).getByTestId('mission-mark')).toHaveCount(0);

  // not done yet: the server refuses a claim
  const mission = ((await (await request.get('/api/missions')).json()) as { id: string; book: string }[]).find((x) => x.book === tag)!;
  expect((await request.post(`/api/missions/${mission.id}/claim`, { data: { date: appToday() } })).status()).toBe(400);

  // the target is met: Done, the mark goes, Claim inserts B$ 20 at that book
  await createBet(request, { betText: `${tag} second`, book: tag, placedDate: '2000-01-03', gameDate: '2000-01-03', stake: 40, odds: 2 });
  await page.goto('/missions');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(m.getByTestId('mission-progress')).toContainText(/R\$\s100,00 of R\$\s100,00/);
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await openFinishedMissions(page);
  await expect(m.getByTestId('mission-state')).toHaveText('Claimed');
  await expect(m.getByRole('button', { name: 'Claim', exact: true })).toHaveCount(0);
  await saved(page);
  expect(await rewards(request, tag)).toMatchObject([{ money: 'bonus', amount: 20, note: `Mission: ${tag} bet 100 for a bonus` }]);
  await page.getByTestId('bankroll').click();
  await expect(page.getByTestId('bankroll-books-bonus').getByTestId('bankroll-book').filter({ hasText: tag })).toContainText(/B\$\s20,00/);
  await page.keyboard.press('Escape');

  // once: a second claim is refused and adds nothing
  expect((await request.post(`/api/missions/${mission.id}/claim`, { data: { date: appToday() } })).status()).toBe(409);
  expect(await rewards(request, tag)).toHaveLength(1);

  // Ctrl+Z undoes the claim: the bonus leaves the bankroll, the mission is Done again and can be claimed again
  await page.keyboard.press('Control+z');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await saved(page);
  expect(await rewards(request, tag)).toHaveLength(0);
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Claimed');
  await saved(page);
  expect(await rewards(request, tag)).toHaveLength(1);
  // it survives a reload
  await page.reload();
  await openFinishedMissions(page);
  await expect(m.getByTestId('mission-state')).toHaveText('Claimed');
});

test('BT-76: a mission ending today with work left shows in the top bar; edit, delete and Ctrl+Z', async ({ page, request, tag }) => {
  const today = appToday();
  const res = await request.post('/api/missions', { data: { book: tag, task: `${tag} three bets`, targetKind: 'bets', target: 3, minOdds: 1.5, startDate: '2000-01-01', endDate: today, rewardAmount: 10 } });
  expect(res.status(), await res.text()).toBe(201);
  await createBet(request, { betText: `${tag} counts`, book: tag, placedDate: '2000-01-02', gameDate: '2000-01-02', stake: 10, odds: 2 });
  await createBet(request, { betText: `${tag} low odds`, book: tag, placedDate: '2000-01-02', gameDate: '2000-01-02', stake: 10, odds: 1.2 });

  await page.goto('/');
  const badge = page.getByTestId('missions-ending');
  await expect(badge).toHaveAttribute('title', new RegExp(`${tag} three bets \\(1 of 3 bets, ends today\\)`));
  await badge.click();
  await expect(page).toHaveURL(/\/missions$/);
  const m = card(page, tag);
  await expect(m.getByTestId('mission-progress')).toHaveText('1 of 3 bets · ends today');
  await expect(m).toContainText('Only: odds 1.5 or more');

  // edit: one bet is enough → Done, and nothing is ending any more
  await m.getByRole('button', { name: 'Edit mission' }).click();
  const form = page.getByRole('dialog', { name: 'Edit mission' });
  await form.getByLabel('Target', { exact: true }).fill('1');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await expect(page.getByTestId('missions-ending').and(page.locator(`[title*="${tag}"]`))).toHaveCount(0);

  // delete, then Ctrl+Z puts it back as it was
  await m.getByRole('button', { name: 'Delete mission' }).click();
  await expect(m).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(m.getByTestId('mission-state')).toHaveText('Done');
  await saved(page);
  await page.reload();
  await expect(m.getByTestId('mission-progress')).toContainText('1 of 1 bet');
});
