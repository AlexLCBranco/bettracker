// BT-340: a bet on a player and stat already won on tonight: the note in the window, AGAIN on the row, "Going back" in Analytics.
import { betsTagged, createBet, expect, saved, test } from './helpers';

const DAY = '2026-10-22';

test('BT-340: a second Sengun bet after a won one says so, is marked AGAIN, and counts in "Going back"', async ({ page, request, tag }) => {
  test.skip(!!process.env.E2E_BASE_URL, 'the live record is not the test’s');
  await page.clock.setFixedTime(new Date(`${DAY}T22:00:00-03:00`));
  // only this test's bets reach the page
  await page.route('**/bets/api/bets', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: ((await res.json()) as { book: string }[]).filter((b) => b.book.includes(tag)) });
  });
  const who = `Sengun${tag.replace(/\W|\d/g, '')}`;
  const make = (n: number, result: string, over = {}) => createBet(request, { book: tag, betText: '', placedDate: DAY, gameDate: DAY, stake: 10, odds: 2, unitSize: 10, result, legs: [{ sport: 'NBA', game: 'Rockets @ Knicks', market: 'Points', selection: `${who} ${n} pts`, odds: 2, result }], ...over });
  // an evening before: he went back and gave it back
  const old = await make(2, 'won', { placedDate: '2026-10-20', gameDate: '2026-10-20' });
  await make(4, 'lost', { placedDate: '2026-10-20', gameDate: '2026-10-20', again: [old.id] });
  await make(2, 'won');

  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  await form.getByLabel('Stake', { exact: true }).fill('10');
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Book', { exact: true }).fill(tag);
  await form.getByLabel('Sport', { exact: true }).fill('NBA');
  await form.getByLabel('Market', { exact: true }).fill('Points');
  const note = form.getByTestId('going-back-note');
  await form.getByLabel('Selection', { exact: true }).fill('Brunson 9 pts');
  await expect(note).toHaveCount(0);
  await form.getByLabel('Selection', { exact: true }).fill(`${who} 6 pts`);
  await expect(note).toHaveText(`You already won ${who} 2 pts tonight. Going back: 0 won, 1 lost, -1u.`);
  await form.getByLabel('Stake', { exact: true }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-340-form.png` });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();
  await saved(page);
  const made = (await betsTagged(request, tag)).find((b) => b.legs[0]!.selection === `${who} 6 pts`)!;
  await expect(page.locator(`tr[data-bet-id="${made.id}"]`).getByTestId('mark-chip')).toHaveText(['Again']);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-340-rows.png` });

  await page.goto('/analytics');
  await page.getByRole('button', { name: 'All', exact: true }).first().click();
  const line = page.getByTestId('going-back-line');
  await expect(line).toContainText('went back 0–1 (1 pending)');
  await expect(line).toContainText('gave it back 1 of 1');
  if (process.env.SHOT) await line.scrollIntoViewIfNeeded();
  for (const [text, n] of [['2–0', 2], ['0–1', 2], ['1 of 1', 2]] as const) {
    await line.getByRole('button', { name: text, exact: true }).click();
    await expect(page.getByTestId('bets-popup-line')).toHaveCount(n);
    if (process.env.SHOT && text === '1 of 1') await page.screenshot({ path: `${process.env.SHOT}-340-line.png` });
    await page.keyboard.press('Escape');
  }
});
