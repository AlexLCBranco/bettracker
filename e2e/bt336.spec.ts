// BT-336: W on a pick is W on every other open bet with that same pick, in one undo step.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-336: W on "Brighton G" in one rollover sets the other one too, and a solo; Undo takes all back', async ({ page, request, tag }) => {
  const team = `Brighton${tag.replace(/\W|\d/g, '')}`;
  const goal = { sport: 'Soccer', game: `Chelsea vs ${team}`, market: 'G', selection: `${team} G`, odds: 1.5 };
  const shot = async (n: string, other: string) => {
    const rolloverId = `${tag}-${n}`;
    await createBet(request, { book: tag, betText: `${tag} first ${n}`, result: 'won', stake: 10, odds: 1.2, rolloverId, banked: true });
    return createBet(request, { book: tag, betText: '', type: 'combination', stake: 12, odds: 3, rolloverId, legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points', selection: other, odds: 2 }, goal] });
  };
  const a = await shot('a', 'Brunson 6 4q pts');
  const b = await shot('b', 'Morant 10 2h pts');
  const solo = await createBet(request, { book: tag, betText: `${tag} alone`, legs: [goal], odds: 1.5 });
  const line2 = await createBet(request, { book: tag, betText: `${tag} two goals`, legs: [{ ...goal, selection: `${team} 2G` }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(team);
  await page.getByLabel('Search bets').blur();
  const leg = (id: string) => page.locator(`[data-leg-of="${id}"]`).nth(1);
  if (!(await leg(a.id).isVisible())) await page.locator(`[data-bet-id="${a.id}"]`).getByRole('button', { name: 'Show legs' }).click();
  await leg(a.id).getByRole('button', { name: 'Mark leg 2 Won' }).click();

  const toast = page.getByRole('status').filter({ hasText: 'Also set on 2 more' });
  await expect(toast).toContainText('Morant 10 2h pts');
  await expect(toast).toContainText(`${tag} alone`);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-336.png` });
  const stored = async () => new Map((await betsTagged(request, tag)).map((x) => [x.id, [x.result, ...x.legs.map((l) => l.result)]]));
  await saved(page);
  let now = await stored();
  expect([a, b].map((x) => now.get(x.id))).toEqual([['pending', 'pending', 'won'], ['pending', 'pending', 'won']]);
  expect([now.get(solo.id)![0], now.get(line2.id)![0]]).toEqual(['won', 'pending']);

  await toast.getByRole('button', { name: /Undo/ }).click();
  await expect(leg(a.id).getByRole('button', { name: 'Mark leg 2 Won' })).toBeVisible();
  await saved(page);
  await expect.poll(async () => { now = await stored(); return [a, b, solo].map((x) => now.get(x.id)!.at(x === solo ? 0 : 2)); }).toEqual(['pending', 'pending', 'pending']);

  // set in the bet window it goes the same way
  const row = page.locator(`tr[data-bet-id="${solo.id}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Edit bet' });
  await form.getByLabel('Result', { exact: true }).selectOption('lost');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Bet updated · Also set on 2 more' })).toBeVisible();
  await saved(page);
  now = await stored();
  expect([a, b].map((x) => now.get(x.id)![0])).toEqual(['lost', 'lost']);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => { now = await stored(); return [a, b, solo].map((x) => now.get(x.id)![0]); }).toEqual(['pending', 'pending', 'pending']);
});
