// BT-205: every rung of a ladder starts with a header line of its own, in the table's columns, with a gap before the next.
import type { APIRequestContext, Locator } from '@playwright/test';
import { betsTagged, createBet, expect, openRungs, saved, test } from './helpers';

const day = { placedDate: '2000-01-01', gameDate: '2000-01-01' };
const ladder = { goalRungs: null, goalAmount: null, taken: false };

/** Rung 1: a dutch, one side won; rung 2: one plain bet, being played. */
async function make(request: APIRequestContext, tag: string) {
  const on = { ...day, rolloverId: `la-${tag}`, ladder };
  for (const [n, result] of [['one', 'won'], ['two', 'lost']]) await createBet(request, { ...on, dutchId: `du-${tag}`, stake: 10, odds: 3, result, legs: [{ sport: 'NBA', selection: `${tag} ${n}`, odds: 3, result }] });
  return createBet(request, { ...on, betText: `${tag} plain`, stake: 30, odds: 2.5, legs: [{ sport: 'NBA', game: 'Suns vs Lakers', selection: `${tag} plain`, odds: 2.5 }] });
}
const box = async (l: Locator) => (await l.boundingBox())!;

test('BT-205: a dutch rung and a plain one have a header each, in line with the ladder\'s columns, on both pages', async ({ page, request, tag }) => {
  const plain = await make(request, tag);
  for (const path of ['/', `/ladders?sel=rollover:la-${tag}`]) {
    await page.goto(path);
    if (path === '/') await page.getByLabel('Search bets').fill(tag);
    else await openRungs(page);
    const top = page.locator(`[data-key="rollover:la-${tag}"]`);
    const heads = page.locator('tr[data-rung]');
    await expect(heads).toHaveCount(2);
    await expect(heads.getByTestId('chain-label')).toHaveText(['Rung 1', 'Rung 2']);
    await expect(heads.nth(0)).toContainText('Dutch');
    await expect(heads.nth(1)).toContainText(`${tag} plain`);
    await expect(heads.nth(0).locator('[data-col=stake]')).toContainText('20,00');
    await expect(heads.nth(1).locator('[data-col=stake]')).toContainText('30,00');
    await expect(heads.nth(1).locator('[data-col=odds]')).toHaveText('2.50');
    await expect(heads.nth(0).locator('[data-col=result]')).toHaveText('Lives');
    await expect(heads.nth(1).locator('[data-col=result]')).toHaveText('Pending');
    for (const col of ['stake', 'odds', 'profit', 'result']) {
      const want = await box(top.locator(`[data-col=${col}]`));
      for (const i of [0, 1]) {
        const got = await box(heads.nth(i).locator(`[data-col=${col}]`));
        expect([Math.round(got.x), Math.round(got.width)]).toEqual([Math.round(want.x), Math.round(want.width)]);
      }
    }
    // one gap, between the last split and the next header; the bet's own line right under its header
    const gap = page.getByTestId('rung-gap');
    await expect(gap).toHaveCount(1);
    const [split, g, head, line] = [await box(page.getByTestId('bet-row').filter({ hasText: `${tag} two` })), await box(gap), await box(heads.nth(1)), await box(page.locator(`[data-bet-id="${plain.id}"]`))];
    expect(g.height).toBeGreaterThanOrEqual(20);
    expect(Math.abs(split.y + split.height - g.y)).toBeLessThan(2);
    expect(Math.abs(g.y + g.height - head.y)).toBeLessThan(2);
    expect(Math.abs(head.y + head.height - line.y)).toBeLessThan(2);
    await page.screenshot({ path: `test-results/bt205-${path === '/' ? 'bets' : 'ladders'}.png` });
  }
});

test('BT-205: the plain bet keeps its settle buttons on its line, and folded on the header', async ({ page, request, tag }) => {
  const plain = await make(request, tag);
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  await openRungs(page);
  const line = page.locator(`[data-bet-id="${plain.id}"]`);
  const head = page.locator('tr[data-rung="2"]');
  await expect(line.getByLabel('Mark Won')).toBeVisible();
  await expect(line).toContainText('Lakers');
  await expect(line.getByTestId('chain-label')).toHaveCount(0);
  await head.getByTestId('chevron').click();
  // the header is the bet's row now
  await expect(line).toHaveAttribute('data-rung', '2');
  await expect(page.getByTestId('rung-row')).toHaveCount(0);
  await head.getByLabel('Mark Won').click();
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === plain.id)!.result).toBe('won');
  await head.getByTestId('chevron').click();
  await expect(page.getByTestId('rung-row')).toHaveCount(1);
});
