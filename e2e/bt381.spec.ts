// BT-381: "Copy picture" on a ladder's climb and on Analytics' tables.
import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

/** The picture on the clipboard: its size, the colour of its corner's inside, and the file. */
async function picture(page: Page, name: string, colours: string[] = []) {
  // the old notice may still be up: wait for the picture itself
  await expect.poll(() => page.evaluate(async () => (await navigator.clipboard.read())[0]!.types.includes('image/png'))).toBe(true);
  const got = await page.evaluate(async (colours) => {
    const [item] = await navigator.clipboard.read();
    const blob = await item!.getType('image/png');
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const all = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    let clear = 0;
    let light = 0;
    for (let i = 0; i < all.length; i += 4) {
      if (all[i + 3]! < 255) clear++;
      if (all[i]! > 200) light++;
    }
    // of each colour: the most of it in one row, as a share of the width (a line, not a word)
    const rows = colours.map((c) => {
      const dot = new OffscreenCanvas(1, 1).getContext('2d')!;
      dot.fillStyle = c;
      dot.fillRect(0, 0, 1, 1);
      const want = dot.getImageData(0, 0, 1, 1).data;
      let most = 0;
      let total = 0;
      for (let y = 0; y < bmp.height; y++) {
        let n = 0;
        for (let x = 0; x < bmp.width; x++) {
          const i = 4 * (y * bmp.width + x);
          if ([0, 1, 2].every((k) => Math.abs(all[i + k]! - want[k]!) < 24)) n++;
        }
        most = Math.max(most, n);
        total += n;
      }
      return { line: most / bmp.width, total };
    });
    return { rows, width: bmp.width, height: bmp.height, clear, light, bytes: [...new Uint8Array(await blob.arrayBuffer())] };
  }, colours);
  writeFileSync(`test-results/bt381-${name}.png`, Buffer.from(got.bytes));
  // dark all over, with something written on it
  expect(got.clear).toBe(0);
  expect(got.light).toBeGreaterThan(200);
  return got;
}
/** Nothing on the clipboard, so that the next picture read is the next one made. */
const empty = (page: Page) => page.evaluate(() => navigator.clipboard.writeText('-'));
const strokeOf = (page: Page, path: string) => page.locator(path).first().evaluate((el) => getComputedStyle(el).stroke);
const copied = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Copied. Paste it anywhere.' })).toBeVisible();

/** What was drawn: the words of each picture, caught as it is put on the page for the copy. */
const watch = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => n instanceof HTMLElement && n.getAttribute('aria-hidden') === 'true' && n.style.left === '-100000px' && setTimeout(() => seen.push(n.innerText))))).observe(document.body, { childList: true });
  });
const seen = (page: Page) => page.evaluate(() => (window as unknown as { __seen: string[] }).__seen.at(-1) ?? '');

const on = (day: string) => ({ placedDate: day, gameDate: day });

test.beforeEach(async ({ context }) => context.grantPermissions(['clipboard-read', 'clipboard-write']));

test('BT-381: a table of Analytics, with its title and the filters in one line', async ({ page, request, tag }) => {
  for (const [result, sport] of [['won', 'Basketball'], ['lost', 'Football'], ['won', 'Tennis']] as const)
    await createBet(request, { ...on(sport === 'Tennis' ? '2000-01-03' : '2000-01-02'), betText: `${tag} ${sport}`, result, stake: 100, odds: 1.9, situation: 'live', money: 'real', legs: [{ sport, game: '', market: 'Moneyline', selection: tag, odds: 1.9, result, actual: '' }] });
  const d = `${tag}-d`.replace(/[^A-Za-z0-9_-]/g, '');
  for (const [odds, result] of [[3.7, 'won'], [2.52, 'lost']] as const)
    await createBet(request, { dutchId: d, result, stake: 50, odds, situation: 'live', money: 'real', legs: [{ sport: 'Basketball', game: '', market: 'Points', selection: `${tag} ${odds}`, odds, result, actual: '' }] });
  await page.goto('/analytics');
  await page.getByRole('radio', { name: 'Live' }).first().click();
  await expect(page.getByTestId('breakdown').getByTestId('analytics-row').first()).toBeVisible();
  await watch(page);

  const box = (await page.getByTestId('breakdown').boundingBox())!;
  await page.getByRole('button', { name: 'Copy picture: By sport' }).click();
  await copied(page);
  const table = await picture(page, 'breakdown');
  // as wide as on the page, at 2x, and no room left over from the row of buttons that is not in it
  expect(Math.abs(table.width - 2 * box.width)).toBeLessThan(6);
  expect(table.height).toBeLessThan(2 * box.height + 40);
  const text = await seen(page);
  expect(text).toMatch(/^By sport\n+.* · All time · Live bets only/);
  expect(text).toContain('Football');
  expect(text).not.toMatch(/Copy|Special game/);

  await empty(page);
  await page.getByRole('button', { name: 'Copy picture: Performance Over Time' }).click();
  await expect.poll(() => seen(page)).toMatch(/^Performance Over Time/);
  await copied(page);
  const chart = await picture(page, 'performance', [await strokeOf(page, '.recharts-area-curve')]);
  expect(chart.rows[0]!.total).toBeGreaterThan(200);

  await page.goto('/analytics?tab=dutches');
  await empty(page);
  await watch(page);
  await page.getByRole('button', { name: 'Copy picture: Dutches by level' }).click();
  await copied(page);
  await picture(page, 'by-level');
  expect(await seen(page)).toMatch(/^Dutches by level\n/);
  expect((await seen(page)).match(/by level/gi)).toHaveLength(1);
  await page.screenshot({ path: 'test-results/bt381-page.png', fullPage: true });
});

test('BT-381: a ladder’s climb as it is drawn, without its buttons', async ({ page, request, tag }) => {
  const rolloverId = `ro-${tag}`.replace(/[^A-Za-z0-9_-]/g, '');
  const ladder = { goalRungs: null, goalAmount: 1000, taken: false };
  await createBet(request, { rolloverId, ladder, betText: `${tag} one`, stake: 100, odds: 2, result: 'won', money: 'real' });
  await createBet(request, { rolloverId, ladder, betText: `${tag} two`, stake: 200, odds: 1.8, money: 'real' });
  await page.goto('/ladders');
  const climb = page.getByTestId('ladder-climb').first();
  await expect(climb).toBeVisible();
  await watch(page);
  await climb.getByRole('button', { name: 'Copy picture: The climb' }).click();
  await copied(page);
  const box = (await climb.boundingBox())!;
  // the steps and the goal's dashed line are in it, not the words alone
  const png = await picture(page, 'climb', [await strokeOf(page, '[data-testid="ladder-climb"] path.stroke-indigo-400'), await strokeOf(page, '[data-testid="ladder-climb"] path.stroke-emerald-400')]);
  for (const row of png.rows) expect(row.line).toBeGreaterThan(0.2);
  expect(Math.abs(png.width - 2 * box.width)).toBeLessThan(6);
  const text = await seen(page);
  expect(text).toMatch(/^The climb/);
  expect(text).toContain(`${tag} two`);
  expect(text).not.toMatch(/Bigger|Copy/);
  await page.screenshot({ path: 'test-results/bt381-climb-page.png' });
});
