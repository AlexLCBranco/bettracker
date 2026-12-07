// BT-75: "Copy cards" on a day header and in the multi-select bar puts a picture of the bets on the clipboard, one
// card per row (a dutch is ONE card), on throwaway bets only (the search box keeps the table to this test's tag).
import { createBet, expect, test } from './helpers';
import type { Page } from '@playwright/test';
import { CARD_GAP, CARD_WIDTH } from '../src/lib/cards';

/** The picture on the clipboard: its type and its size in pixels. */
const clipboardImage = (page: Page) =>
  page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    const blob = await item!.getType('image/png');
    const bmp = await createImageBitmap(blob);
    // any pixel drawn at all: the picture is not blank
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    let painted = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) painted++;
    return { types: [...item!.types], width: bmp.width, height: bmp.height, painted, cornerAlpha: data[3]! };
  });

const width = (cards: number) => (cards * CARD_WIDTH + (cards - 1) * CARD_GAP) * 2;

test('Copy cards: a day is one picture, a dutch one card; the select bar copies only the selected', async ({ page, request, tag, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const day = { placedDate: '2000-01-02', gameDate: '2000-01-02' };
  const solo = (n: number) => createBet(request, { ...day, betText: `${tag} solo ${n}`, legs: [{ selection: `${tag} solo ${n}`, game: `${tag} A vs ${tag} B`, odds: 2 }] });
  const s1 = await solo(1);
  const s2 = await solo(2);
  for (const n of [1, 2]) await createBet(request, { ...day, dutchId: `${tag}-d`, betText: `${tag} split ${n}`, odds: 3, legs: [{ selection: `${tag} split ${n}`, odds: 3 }] });

  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const header = page.locator('[data-testid="day-header"][data-date="2000-01-02"]');
  await expect(page.getByTestId('dutch-row')).toHaveCount(1);

  // the day: 2 solos + 1 dutch (2 bets) = 3 cards, in 3 equal columns at 2×
  await header.getByTestId('copy-cards').click();
  await expect(page.getByText('Copied 3 cards')).toBeVisible();
  const all = await clipboardImage(page);
  expect(all.types).toContain('image/png');
  expect(all.width).toBe(width(3));
  expect(all.height).toBeGreaterThan(100);
  expect(all.painted).toBeGreaterThan(1000);
  // nothing drawn off screen is left in the page
  await expect(page.getByTestId('card-sheet')).toHaveCount(0);

  // the select bar: only the two selected solos
  await page.locator(`[data-bet-id="${s1.id}"] td`).first().click();
  await page.locator(`[data-bet-id="${s2.id}"] td`).first().click({ modifiers: ['Control'] });
  const bar = page.getByTestId('bulk-bar');
  await expect(bar.getByTestId('bulk-count')).toHaveText('2 selected');
  await bar.getByRole('button', { name: 'Copy cards' }).click();
  await expect(page.getByText('Copied 2 cards')).toBeVisible();
  const two = await clipboardImage(page);
  expect(two.width).toBe(width(2));
  expect(two.painted).toBeGreaterThan(1000);
});
