// BT-219: the panel at the right of the Bets and Ladders pages holds still while the list scrolls, and its own scroll
// bar is there only under the pointer.
import type { Locator, Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

// Playwright hides every scroll bar by default
test.use({ viewport: { width: 1900, height: 870 }, launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const day = { placedDate: '2099-01-01', gameDate: '2099-01-01' };
const top = (rail: Locator) => rail.evaluate((e) => e.getBoundingClientRect().top);
const inner = (rail: Locator) => rail.evaluate((e) => e.scrollTop);
/** How many pixels down the bar's 4px strip are lighter than the page: what is really painted, not what the CSS says. */
async function drawn(page: Page, rail: Locator) {
  const strip = await rail.evaluate((e) => {
    const b = e.getBoundingClientRect();
    return { x: Math.floor(b.right - e.clientLeft - 3), y: Math.ceil(b.top + 16), width: 2, height: Math.floor(b.height - 32) };
  });
  const png = (await page.screenshot({ clip: strip })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.width, img.height];
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let y = 0; y < c.height; y++) if (px[y * c.width * 4]! > 45) n++;
    return n;
  }, png);
}

/** The page scrolled to 1px, part-way and its end: the panel has not moved, under the header and inside the window. */
async function holdsStill(page: Page, rail: Locator) {
  const at = await top(rail);
  const header = (await page.locator('header').first().boundingBox())!;
  expect(at - header.height).toBeGreaterThanOrEqual(0);
  expect(at - header.height).toBeLessThanOrEqual(16);
  for (const y of [1, 60, 300, 1e6]) {
    await page.evaluate((to) => window.scrollTo(0, to), y);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(Math.abs((await top(rail)) - at), `scrolled to ${y}`).toBeLessThan(0.6);
    expect(await rail.evaluate((e) => e.getBoundingClientRect().bottom <= window.innerHeight)).toBe(true);
  }
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  await page.evaluate(() => window.scrollTo(0, 0));
}

/** Taller than the window: 4px kept for the bar, drawn only with the pointer on the panel; the wheel scrolls it. */
async function barOnHover(page: Page, rail: Locator) {
  expect(await rail.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  expect(await rail.evaluate((e) => e.getBoundingClientRect().bottom)).toBeGreaterThan(870 - 40);
  await page.mouse.move(400, 500);
  expect(await rail.evaluate((e) => (e as HTMLElement).offsetWidth - e.clientWidth - 2 * e.clientLeft)).toBe(4);
  await expect.poll(() => drawn(page, rail)).toBe(0);
  await rail.hover({ position: { x: 100, y: 300 } });
  await expect.poll(() => drawn(page, rail)).toBeGreaterThan(100);
  await page.mouse.wheel(0, 150);
  await expect.poll(() => inner(rail)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
}

test('BT-219: the Ladders page’s panel', async ({ page, request, tag }) => {
  for (let i = 0; i < 8; i++) await createBet(request, { ...day, betText: `${tag} l${i}`, stake: 10, odds: 2, rolloverId: `ro-${tag}-${i}`, ladder: { goalRungs: null, goalAmount: 1000, taken: false } });
  await page.goto('/ladders');
  const rail = page.getByTestId('ladder-rail');
  await expect(rail).toBeVisible();
  expect(await inner(rail)).toBe(0);
  await holdsStill(page, rail);
  await barOnHover(page, rail);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-ladders.png` });

  // another ladder: from its top
  const climb = rail.getByTestId('ladder-climb');
  const was = await climb.getAttribute('data-ladder');
  const other = `ro-${tag}-${was === `ro-${tag}-6` ? 7 : 6}`;
  await page.locator(`[data-testid="rollover-row"][data-rollover-id="${other}"]`).locator('[data-col=profit]').click();
  await expect(climb).toHaveAttribute('data-ladder', other);
  expect(await inner(rail)).toBe(0);
});

test('BT-219: the Bets page’s panel', async ({ page, request, tag }) => {
  const ids: string[] = [];
  for (let i = 0; i < 16; i++) ids.push((await createBet(request, { ...day, betText: `${tag} b${i}`, stake: 10, odds: 2, ...(i > 13 ? { preAnalysis: 'a line\n'.repeat(60) + 'end' } : {}) })).id);
  await page.goto('/?tab=all');
  const rail = page.getByTestId('day-rail');
  await expect(rail).toBeVisible();
  await holdsStill(page, rail);
  const open = (id: string) => page.locator(`tr[data-key="bet:${id}"] [data-col=profit]`).click();
  await open(ids[15]!);
  await expect(rail.getByTestId('rail-name')).toContainText(`${tag} b15`);
  await holdsStill(page, rail);
  await barOnHover(page, rail);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-bets.png` });
  await open(ids[14]!);
  await expect(rail.getByTestId('rail-name')).toContainText(`${tag} b14`);
  expect(await inner(rail)).toBe(0);

  // a bet that fits: no room kept, nothing to scroll
  await open(ids[13]!);
  await expect(rail.getByTestId('rail-name')).toContainText(`${tag} b13`);
  expect(await rail.evaluate((e) => (e as HTMLElement).offsetWidth - e.clientWidth - 2 * e.clientLeft)).toBe(0);
});
