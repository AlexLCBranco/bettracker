// BT-224: what a player finished with, typed on one bet, is on every bet on that pick, in one undo step.
import { betsTagged, createBet, expect, saved, test } from './helpers';

test('BT-224: typed on a ladder’s rung, both singles show it; another number stays and says so; Ctrl+Z takes all back', async ({ page, request, tag }) => {
  const player = `Wemby${tag.replace(/\W|\d/g, '')}`;
  const make = (line: string, over: Record<string, unknown> = {}, actual = '') => createBet(request, { book: tag, betText: '', legs: [{ sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points', selection: `${player} ${line}`, odds: 2, actual }], ...over });
  const rung = await make('30 pts', { rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  const singles = [await make('30 pts'), await make('28 pts')];
  const other = await make('25 pts', {}, '33');
  const half = await make('12 pts', { part: '2h' });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(player);
  const row = (id: string) => page.locator(`tr[data-bet-id="${id}"]`);
  const actual = (id: string) => row(id).getByTestId('actual');
  await expect(actual(other.id)).toHaveText('→ 33');

  await row(rung.id).hover();
  await row(rung.id).getByTestId('annotate').click();
  await page.getByRole('combobox', { name: 'Actual result and label' }).fill('34');
  await page.keyboard.press('Enter');
  for (const b of singles) await expect(actual(b.id)).toContainText('→ 34');
  await expect(actual(half.id)).toHaveCount(0);
  await expect(actual(other.id)).toContainText('→ 33 (another bet on this has 34)');
  await expect(row(rung.id).getByTestId('other-actual')).toHaveText('(another bet on this has 33)');
  await saved(page);
  const stored = async () => new Map((await betsTagged(request, tag)).map((b) => [b.id, [b.legs[0]!.actual, b.result]]));
  let now = await stored();
  expect([rung, ...singles, other, half].map((b) => now.get(b.id))).toEqual([['34', 'pending'], ['34', 'pending'], ['34', 'pending'], ['33', 'pending'], ['', 'pending']]);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-224.png` });

  // one step back
  await page.keyboard.press('Control+z');
  for (const b of [rung, ...singles]) await expect(actual(b.id)).toHaveCount(0);
  await saved(page);

  // from the bet form too, and cleared there it is cleared on that bet only
  const form = page.getByRole('dialog');
  const typeIn = async (id: string, text: string) => {
    await row(id).hover();
    await row(id).getByRole('button', { name: 'Edit', exact: true }).click();
    await form.getByLabel('What happened').fill(text);
    await page.keyboard.press('Control+Enter');
    await expect(form).toHaveCount(0);
    await saved(page);
  };
  await typeIn(singles[0]!.id, '35');
  await expect(actual(rung.id)).toContainText('→ 35');
  await expect(actual(singles[1]!.id)).toContainText('→ 35');
  await typeIn(singles[0]!.id, '');
  await expect(actual(singles[0]!.id)).toHaveCount(0);
  now = await stored();
  expect([rung, ...singles].map((b) => now.get(b.id)![0])).toEqual(['35', '', '35']);
});
