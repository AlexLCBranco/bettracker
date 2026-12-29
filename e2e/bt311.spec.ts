// BT-311: "bet 30 on this game, get 25 in bonus to bet on that same game live": the claim puts it in the bankroll with that
// limit, the app reminds of it on the game's day, and the live bet placed with it is tied to the mission by a question.
import { betsTagged, createBet, expect, newMission, openFinishedMissions, saved, test } from './helpers';

/** The app's "today" in the browser's time zone (America/Sao_Paulo; the day starts at 05:00, src/lib/dates.ts). */
const today = () => new Date(Date.now() - 5 * 3_600_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

test('BT-311: a bonus for one game, live: claimed, reminded of, played and tied; the card shows what it paid', async ({ page, request, tag }) => {
  const day = today();
  const shown = day.split('-').reverse().join('/');
  const game = `Brazil${tag.replace(/[^a-z0-9]/gi, '')} x Chile`;
  const m = await newMission(page, tag, '30', async (form) => {
    await form.getByLabel('Game', { exact: true }).fill(game);
    await form.getByLabel('Game date').fill(shown);
    await form.getByRole('button', { name: 'the same game' }).click();
    await expect(form.getByLabel('Bonus only on')).toHaveValue(game);
    await expect(form.getByLabel('Bonus day')).toHaveValue(shown);
    await form.getByLabel('Bonus live or pregame').selectOption('live');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-311-form.png` });
  });
  const limit = `only on ${game} (${shown}), live`;
  await expect(m).toContainText(limit);
  await createBet(request, { betText: `${tag} first`, book: tag, stake: 30, result: 'lost', placedDate: day, gameDate: day, legs: [{ sport: 'Football', game, market: 'Moneyline', selection: 'Brazil', odds: 2 }] });
  await page.reload();
  await expect(page.getByTestId('bonus-reminders').filter({ hasText: tag })).toHaveCount(0);
  await m.getByRole('button', { name: 'Claim', exact: true }).click();
  await saved(page);

  // in the bankroll until the game's day, with its limit
  const entry = ((await (await request.get('/api/money')).json()) as { book: string; note: string; expiry: string; mission: string }[]).find((e) => e.book === tag)!;
  expect(entry).toMatchObject({ expiry: day, note: `Mission: ${tag} mission · ${limit}` });
  expect(entry.mission).toBeTruthy();
  const reminder = page.getByTestId('bonus-reminders').getByRole('listitem').filter({ hasText: tag });
  await expect(reminder).toContainText(new RegExp(`B\\$\\s25,00 bonus to play on ${game} today, live`));
  const mark = page.getByTestId('missions-ending').and(page.locator(`[title*="bonus to play on ${game} today, live"]`));
  await expect(mark).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-311-reminder.png` });

  // once claimed, its limit is as it is in the bankroll
  await openFinishedMissions(page);
  await m.getByRole('button', { name: 'Edit mission' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit mission' }).getByLabel('Bonus only on')).toBeDisabled();
  await page.keyboard.press('Escape');

  // a bonus bet on another game is only warned about, and nothing is asked
  await page.goto('/');
  const form = page.getByRole('dialog', { name: 'New bet' });
  const add = async (name: string, on: string) => {
    await page.getByRole('button', { name: 'Full form' }).click();
    await form.getByLabel('Money').selectOption('bonus');
    await form.getByLabel('Stake', { exact: true }).fill('10');
    await form.getByLabel('Odds', { exact: true }).fill('3');
    await form.getByLabel('Book', { exact: true }).fill(tag);
    await form.getByLabel('Sport', { exact: true }).fill('Football');
    await form.getByLabel('Game', { exact: true }).fill(on);
    await form.getByLabel('Bet text').fill(`${tag} ${name}`);
    await form.getByLabel('Situation').selectOption('live');
  };
  const save = async () => {
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(form).toBeHidden();
    await saved(page);
  };
  await add('elsewhere', 'Peru x Bolivia');
  await expect(form.getByTestId('bonus-limit')).toHaveText(new RegExp(`^⚠ B\\$\\s25,00 of it is only on ${game}`));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-311-warn.png` });
  await save();
  const ask = page.getByTestId('bonus-ask');
  await expect(ask).toHaveCount(0);

  // on the game: asked once, "No" leaves it to be played
  await add('declined', game);
  await expect(form.getByTestId('bonus-limit')).not.toContainText('⚠');
  await save();
  await expect(ask).toContainText(`${tag} mission`);
  await ask.getByRole('button', { name: 'No' }).click();
  await expect(ask).toHaveCount(0);
  await expect(mark).toBeVisible();
  await add('played', game);
  await save();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-311-ask.png` });
  await ask.getByRole('button', { name: /^Yes, B\$\s25,00$/ }).click();
  await expect(ask).toHaveCount(0);
  await expect(mark).toHaveCount(0);
  await saved(page);

  await page.goto('/missions');
  await openFinishedMissions(page);
  const line = m.getByTestId('mission-bonus');
  await expect(line).toContainText(`→ ${tag} played`);
  await expect(line).toContainText('still running');
  await expect(page.getByTestId('bonus-reminders').filter({ hasText: tag })).toHaveCount(0);
  const played = (await betsTagged(request, tag)).find((b) => b.betText === `${tag} played`)!;
  expect((await request.patch(`/api/bets/${played.id}`, { data: { result: 'won' } })).status()).toBe(200);
  await page.reload();
  await openFinishedMissions(page);
  // 10 at 3.00 on a bonus wins 20 of real money
  await expect(line).toContainText(/paid R\$\s20,00/);
  if (process.env.SHOT) await m.screenshot({ path: `${process.env.SHOT}-311-card.png` });
  await page.getByRole('tab', { name: 'Stats' }).click();
  const book = page.getByTestId('mission-books-row').filter({ hasText: tag });
  await expect(book.locator('[data-col=paid]')).toHaveText(/^\+R\$\s20,00$/);
  await expect(book.locator('[data-col=plus]')).toHaveText(/^-R\$\s10,00$/);

  // off, and on the other one from the card
  await page.getByRole('tab', { name: 'Missions', exact: true }).click();
  await openFinishedMissions(page);
  await line.getByRole('button', { name: 'take off' }).click();
  await expect(line).toContainText('not yet played');
  await expect(line.getByLabel('Used on a bet').getByRole('option')).toHaveCount(3);
  await line.getByLabel('Used on a bet').selectOption(played.id);
  await expect(line).toContainText(/paid R\$\s20,00/);
  await saved(page);
});
