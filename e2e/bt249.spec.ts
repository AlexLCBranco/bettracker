// BT-249: the climb says what started the ladder, on its first step or in a line of its own, and a click opens that.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const day = { placedDate: '2099-01-02', gameDate: '2099-01-02' };
const ladder = { goalRungs: null, goalAmount: null, taken: false };
const climbOf = (page: Page, id: string) => page.locator(`[data-testid="ladder-climb"][data-ladder="${id}"]`);
const open = async (page: Page, id: string) => {
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${id}`)}`);
  await expect(climbOf(page, id)).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
};
/** The one place it is shown in. */
const said = (page: Page, id: string) => climbOf(page, id).locator('[data-testid=climb-start], [data-testid=climb-start-line]').filter({ visible: true });

test('BT-249: a ladder from a double dutch win says so, and the click opens the dutch', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  for (const side of ['AD 30 pts', 'Trae 10 ast']) await createBet(request, { dutchId: `${tag}-d`, stake: 50, odds: 3, result: 'won', betText: side, legs: [{ sport: 'Basketball', selection: side, odds: 3 }] });
  await request.put('/api/dutch-notes', { data: { dutchId: `${tag}-d`, name: `${tag} AD or Trae` } });
  // the first one: room on the step; the second: a small start under a high last step
  for (const [n, odds] of [[1, 1.5], [2, 40]] as const) {
    const on = { ...day, rolloverId: `${tag}-l${n}`, ladder, source: { kind: 'dutch-win', dutch: `${tag}-d` } };
    await createBet(request, { ...on, stake: 75, odds, betText: `${tag} rung ${n}` });
    await open(page, `${tag}-l${n}`);
    await expect(said(page, `${tag}-l${n}`)).toHaveText(`Double dutch win: ${tag} AD or Trae`);
    if (process.env.SHOT) await climbOf(page, `${tag}-l${n}`).screenshot({ path: `${process.env.SHOT}-249-${n}.png` });
    // the words are in their step, clear of the amount
    const inside = await climbOf(page, `${tag}-l${n}`).evaluate((c) => {
      const w = c.querySelector('[data-testid=climb-start]')!;
      if (!w.getClientRects().length) return true;
      const [r, s, a] = [w, w.parentElement!, w.parentElement!.querySelector('[data-over]')!].map((e) => e.getBoundingClientRect());
      return r!.left >= s!.left - 1 && r!.right <= s!.right + 1 && r!.bottom <= s!.bottom + 1 && (r!.top >= a!.bottom - 1 || r!.bottom <= a!.top + 1);
    });
    expect(inside).toBe(true);
  }
  await climbOf(page, `${tag}-l2`).getByTestId('climb-step').first().getByRole('button').click();
  await expect(page.locator(`[data-dutch-id="${tag}-d"]`).first()).toHaveAttribute('data-selected', 'true');
});

test('BT-249: with no room on the step it is a line under the title, clickable too', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  const won = await createBet(request, { ...day, betText: `${tag} ${'a long pick '.repeat(80)}`.trim(), stake: 10, odds: 2, result: 'won' });
  const on = { ...day, rolloverId: `${tag}-l`, ladder: { ...ladder, from: [won.id] } };
  // five narrow steps, the first a low one
  for (let i = 0; i < 4; i++) await createBet(request, { ...on, stake: 20 * 2 ** i, odds: 2, result: i < 3 ? 'won' : 'pending', betText: `rung ${i + 1}` });
  await open(page, `${tag}-l`);
  const line = climbOf(page, `${tag}-l`).getByTestId('climb-start-line');
  await expect(line).toContainText(`Picked bet: ${tag} a long pick`);
  await expect(climbOf(page, `${tag}-l`).getByTestId('climb-start')).toBeHidden();
  // the rungs still name themselves
  await expect(climbOf(page, `${tag}-l`).getByTestId('climb-words').filter({ visible: true })).toHaveCount(4);
  await line.getByRole('button').click();
  await expect(page.locator(`[data-bet-id="${won.id}"]`)).toHaveAttribute('data-selected', 'true');
});

test('BT-249: a typed amount says so and opens nothing; no record says nothing', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await createBet(request, { ...day, rolloverId: `${tag}-none`, ladder, betText: `${tag} old`, result: 'lost' });
  await page.goto('/ladders');
  await page.getByRole('button', { name: 'New ladder' }).click();
  const w = page.getByRole('dialog', { name: 'New ladder' });
  await w.getByRole('radio', { name: 'Any amount' }).click();
  await w.getByLabel('Starts with').fill('100');
  await w.getByRole('button', { name: 'Add first bet' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  await form.getByLabel('Odds', { exact: true }).fill('2');
  await form.getByLabel('Bet text').fill(`${tag} one`);
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await saved(page);
  const id = (await betsTagged(request, tag)).find((b) => b.betText === `${tag} one`)!.rolloverId!;
  await open(page, id);
  await expect(said(page, id)).toHaveText('Any amount');
  await expect(climbOf(page, id).getByTestId('climb-step').first().getByRole('button')).toHaveCount(0);
  await page.goto('/ladders');
  await page.locator(`[data-ladder="${tag}-none"]`).getByTestId('finished-line').click();
  await expect(climbOf(page, `${tag}-none`)).toBeVisible();
  await expect(said(page, `${tag}-none`)).toHaveCount(0);
});
