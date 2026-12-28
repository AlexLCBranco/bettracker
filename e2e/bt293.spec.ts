// BT-293: pointing at any odds of the Bets table or the panel says them both ways, decimal and American.
import type { Locator, Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

const day = { placedDate: '2000-01-03', gameDate: '2000-01-03' };

test('BT-293: hover or focus on odds: "1.76 · -132", over the page, not over the number', async ({ page, request, tag }, info) => {
  await page.setViewportSize({ width: 1900, height: 900 });
  const solo = await createBet(request, { ...day, betText: `${tag} solo`, odds: 1.76, stake: 10 });
  const combo = await createBet(request, { ...day, betText: `${tag} combo`, type: 'combination', odds: 4, stake: 10, legs: [{ selection: `${tag} a`, odds: 2.22 }, { selection: `${tag} b`, odds: 1.8 }] });
  const d = `du-${tag}`;
  for (const [stake, odds] of [[579.47, 2.54], [420.53, 3.5]] as const) await createBet(request, { ...day, dutchId: d, stake, odds, betText: '', legs: [{ selection: `${tag} at ${odds}`, odds }] });
  const lost = `ro-${tag}`;
  await createBet(request, { ...day, betText: `${tag} won first`, rolloverId: lost, stake: 10, odds: 1.5, result: 'won' });
  await createBet(request, { ...day, betText: `${tag} then lost`, rolloverId: lost, stake: 15, odds: 2, result: 'lost' });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const tip = page.getByTestId('odds-tip');
  const both = page.getByTestId('odds-both');
  const row = page.locator(`tr[data-bet-id="${solo.id}"]`);
  const dutch = page.locator(`[data-dutch-id="${d}"]`);
  await expect(row).toBeVisible();
  const boxes = () => page.locator('[data-testid=bet-table] td').evaluateAll((tds) => tds.map((t) => { const r = t.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }));
  const says = async (at: Locator, text: string) => {
    await at.scrollIntoViewIfNeeded();
    const before = await boxes();
    await at.hover();
    await expect(both).toHaveText(text);
    const [n, p] = [(await at.boundingBox())!, (await tip.boundingBox())!];
    expect(p.y >= n.y + n.height || p.y + p.height <= n.y, `${text}: off the number`).toBe(true);
    expect(await boxes()).toEqual(before);
  };
  const oddsOf = (r: Locator) => r.locator('[data-col=odds] [data-odds]').first();
  await says(oddsOf(row), '1.76 · -132');
  await page.screenshot({ path: info.outputPath('bt293-bet.png') });
  await page.locator(`tr[data-bet-id="${combo.id}"]`).first().getByTestId('chevron').click();
  await says(page.getByLabel('Edit Leg 1 odds'), '2.22 · +122');
  await says(oddsOf(page.locator(`tr[data-bet-id="${combo.id}"]`).first()), '4.00 · +300');
  await says(dutch.getByTestId('dutch-odds'), '1.47 · -213');
  await expect(tip).toContainText('Combined odds');
  await says(dutch.getByTestId('dutch-odds-all').locator('[data-odds]'), '2.94 · +194');
  await page.screenshot({ path: info.outputPath('bt293-both.png') });
  // what the total's tooltip said is in it
  await says(oddsOf(page.locator(`[data-rollover-id="${lost}"]`).first()), '3.00 · +200');
  await expect(tip).toContainText('would have paid');
  await page.mouse.move(400, 880);
  await expect(tip).toHaveCount(0);

  // the keyboard: Tab shows it, a key closes it, and Enter still edits
  await focusWithTab(page, oddsOf(row));
  await expect(both).toHaveText('1.76 · -132');
  await page.keyboard.press('Enter');
  await expect(row.getByLabel('Odds', { exact: true })).toBeFocused();
  await expect(tip).toHaveCount(0);
  await page.keyboard.press('Escape');

  // the panel's detail
  await dutch.locator('[data-col=profit]').click();
  const stake = page.getByTestId('rail-bet-stake').locator('[data-odds]');
  await says(stake.first(), '1.47 · -213');
  await says(stake.last(), '2.94 · +194');
});

/** Focus as the Tab key gives it: from the element before it. */
async function focusWithTab(page: Page, el: Locator) {
  await el.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(el).toBeFocused();
}
