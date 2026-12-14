// BT-102: pregame bets show a PRE tag where live bets show LIVE; a click on either switches to the other.
import { betsTagged, createBet, expect, saved, test } from './helpers';
import type { Locator } from '@playwright/test';

const box = async (l: Locator) => (await l.boundingBox())!;

test('BT-102: PRE ↔ LIVE on a bet, one undo step per flip; nothing in the line moves', async ({ page, request, tag }) => {
  const b = await createBet(request, { betText: `${tag} lakers ml`, book: `${tag} book`, situation: 'pregame', legs: [{ selection: `${tag} lakers ml`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const row = page.locator(`[data-bet-id="${b.id}"]`);
  const pre = row.getByTestId('pre-tag');
  await expect(pre).toHaveText('PRE');
  const [tag0, book0, odds0] = await Promise.all([box(pre), box(row.getByTestId('book')), box(row.getByTestId('odds'))]);

  await pre.click();
  const live = row.getByTestId('live-tag');
  await expect(live).toHaveText('LIVE');
  await expect(pre).toHaveCount(0);
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.situation).toBe('live');
  const [tag1, book1, odds1] = await Promise.all([box(live), box(row.getByTestId('book')), box(row.getByTestId('odds'))]);
  expect([tag1.x, tag1.width, book1.x, odds1.x]).toEqual([tag0.x, tag0.width, book0.x, odds0.x]);

  await live.click();
  await expect(pre).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.situation).toBe('pregame');

  // Ctrl+Z undoes one flip: live again
  await page.keyboard.press('Control+z');
  await expect(live).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag))[0]!.situation).toBe('live');
});

test('BT-102: a dutch shows one tag for all its splits and flips them all; a split that differs shows its own', async ({ page, request, tag }) => {
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  const mk = (sel: string) => createBet(request, { betText: '', dutchId: d, odds: 3, stake: 50, situation: 'pregame', legs: [{ game: `${tag} g`, selection: `${tag} ${sel}` }] });
  const [a, b] = [await mk('A'), await mk('B')];
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const top = page.locator(`[data-dutch-id="${d}"]`);
  const split = (id: string) => page.locator(`[data-testid=bet-row][data-bet-id="${id}"]`);
  await expect(top.getByTestId('pre-tag')).toBeVisible();
  // the splits share the dutch's situation: no tag of their own
  await expect(split(a.id).getByTestId('pre-tag')).toHaveCount(0);

  await top.getByTestId('pre-tag').click();
  await expect(top.getByTestId('live-tag')).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag)).map((x) => x.situation)).toEqual(['live', 'live']);
  await expect(split(b.id).getByTestId('live-tag')).toHaveCount(0);

  // one undo step brings both back
  await page.keyboard.press('Control+z');
  await expect(top.getByTestId('pre-tag')).toBeVisible();
  await saved(page);
  expect((await betsTagged(request, tag)).map((x) => x.situation)).toEqual(['pregame', 'pregame']);

  // a split that differs: the dutch has no shared tag, each split shows its own
  expect((await request.patch(`/api/bets/${a.id}`, { data: { situation: 'live' } })).ok()).toBe(true);
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  await expect(top.getByTestId('pre-tag')).toHaveCount(0);
  await expect(top.getByTestId('live-tag')).toHaveCount(0);
  await expect(split(a.id).getByTestId('live-tag')).toBeVisible();
  await expect(split(b.id).getByTestId('pre-tag')).toBeVisible();
});
