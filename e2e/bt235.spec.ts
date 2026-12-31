// BT-235: the leg row's boxes hold what is typed: one row on his screen, wrapping on a narrow window.
import type { Locator } from '@playwright/test';
import { createBet, expect, rungWindow, test } from './helpers';

const LEG = { sport: 'Basketball', game: 'Portland Trail Blazers @ Washington Wizards', market: 'Points + assists', selection: 'Shai Gilgeous-Alexander 30+ pts', odds: '12.50', actual: '111-112' };
const fill = async (d: Locator, n: number) => {
  for (const [k, v] of Object.entries(LEG)) await d.getByLabel(`Leg ${n} ${k}`, { exact: true }).fill(v);
  await d.getByLabel(`Leg ${n} result`).selectOption('half-lost');
};
/** Every box of the leg row's own line (its League and Spot are with the Part chips under it, BT-301, BT-333), by where it stands and whether its text fits. */
const boxes = (row: Locator) =>
  row.locator('input.field:not([aria-label$=" league"]):not([aria-label$=" spot"]), select.field').evaluateAll((all) => all.map((e) => ({ name: e.getAttribute('aria-label'), top: Math.round(e.getBoundingClientRect().top), width: Math.round(e.getBoundingClientRect().width), cut: e.scrollWidth > e.clientWidth })));

test('BT-235: at 1900 px a leg is one row with every text whole; at 1024 px it wraps', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} first`, result: 'won', rolloverId: `${tag}-l`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/ladders');
  const rung = await rungWindow(page);
  await rung.getByLabel('Type', { exact: true }).selectOption('combination');
  expect((await rung.boundingBox())!.width).toBeGreaterThan(1500);
  await fill(rung, 1);
  await fill(rung, 2);
  const row = rung.getByTestId('leg-row').first();
  const wide = await boxes(row);
  expect(wide).toHaveLength(7);
  expect(wide.filter((b) => b.cut)).toEqual([]);
  expect(new Set(wide.map((b) => b.top)).size).toBe(1);
  const w = Object.fromEntries(wide.map((b) => [b.name!.replace('Leg 1 ', ''), b.width]));
  expect(Math.min(w.game!, w.selection!)).toBeGreaterThan(Math.max(w.market!, w.sport!, w.odds!, w.result!, w.actual!));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-235-1900.png` });

  await page.setViewportSize({ width: 1024, height: 870 });
  const narrow = await boxes(row);
  expect(narrow.filter((b) => b.cut)).toEqual([]);
  expect(new Set(narrow.map((b) => b.top)).size).toBeGreaterThan(1);
  expect(await rung.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-235-1024.png` });
  await rung.getByRole('button', { name: 'Cancel' }).click();

  // the bet form: the same row; a Solo keeps its narrow window
  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Type', { exact: true }).selectOption('solo');
  expect((await form.boundingBox())!.width).toBeLessThan(800);
  await form.getByLabel('Type', { exact: true }).selectOption('combination');
  await fill(form, 1);
  expect(await boxes(form.getByTestId('leg-row').first())).toEqual(wide.map((b) => ({ ...b, top: expect.any(Number) })));
});
