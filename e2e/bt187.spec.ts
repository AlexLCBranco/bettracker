// BT-187: "Copy from a bet…" where a bet goes into a ladder: a pending or planned bet fills the form, and stays as it is.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, openRungs, rungWindow, saved, test } from './helpers';
import { clearPlans, plan, plansOf } from './plans';

test.afterEach(async ({ page, request, tag }) => {
  await saved(page);
  await clearPlans(request, tag);
});
const seed = (tag: string) => ({ id: `lad-${tag}`, amount: 1747.52, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: new Date().toISOString() });
const shot = async (page: Page, name: string) => {
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-187-${name}.png` });
};

test('first bet from a pending bet, next rung from a planned one', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} Jokic`, stake: 40, odds: 1.9, legs: [{ sport: 'NBA', game: 'Nuggets vs Suns', market: 'Rebounds', selection: `${tag} Jokic`, odds: 1.9 }] });
  await createBet(request, { type: 'combination', betText: `${tag} both`, odds: 4.4, stake: 10, legs: [{ selection: `${tag} Zion`, odds: 2 }, { selection: `${tag} Trae`, odds: 2.1 }] });
  await plan(request, `${tag} Pacers ML`, '2000-01-02');
  const before = await betsTagged(request, tag);
  expect((await request.put('/api/ladder-seeds', { data: seed(tag) })).ok()).toBe(true);
  try {
    await page.goto('/ladders');
    await page.locator(`[data-seed="lad-${tag}"]`).getByRole('button', { name: 'Add first bet' }).click();
    const form = page.getByRole('dialog', { name: 'New bet' });
    const copy = async (text: string) => {
      await form.getByTestId('copy-from-bet').click();
      await form.getByLabel('Search bets to copy').fill(`${tag} ${text}`);
      await expect(form.getByTestId('copy-row')).toHaveCount(1);
      await shot(page, `list-${text}`);
      await form.getByTestId('copy-row').click();
      await expect(form.getByTestId('copy-list')).toHaveCount(0);
    };
    // the combination first: another pick is a third leg (BT-265); as a Solo again it fills the boxes
    await copy('both');
    await expect(form.getByTestId('leg-row')).toHaveCount(2);
    await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('4.40');
    await copy('Jokic');
    await expect(form.getByTestId('leg-row')).toHaveCount(3);
    await form.getByLabel('Type', { exact: true }).selectOption('solo');
    await copy('Jokic');
    await expect(form.getByTestId('leg-row')).toHaveCount(0);
    await expect(form.getByLabel('Stake')).toHaveValue('1747.52');
    await expect(form.getByLabel('Game', { exact: true })).toHaveValue('Nuggets vs Suns');
    await expect(form.getByLabel('Market')).toHaveValue('Rebounds');
    // the odds are selected: typing replaces them
    await expect(form.getByLabel('Odds', { exact: true })).toBeFocused();
    await page.keyboard.type('2');
    await expect(form.getByLabel('Odds', { exact: true })).toHaveValue('2');
    // typed over: asked, and kept when he says no
    page.once('dialog', (d) => (expect(d.message()).toBe('Replace what you typed?'), void d.dismiss()));
    await form.getByTestId('copy-from-bet').click();
    await form.getByLabel('Search bets to copy').fill(`${tag} both`);
    await page.keyboard.press('Enter');
    await expect(form.getByTestId('copy-list')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(form.getByTestId('copy-list')).toHaveCount(0);
    await expect(form.getByLabel('Selection')).toHaveValue(`${tag} Jokic`);
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(form).toBeHidden();
    await saved(page);
    const now = await betsTagged(request, tag);
    expect(now.find((b) => b.rolloverId)).toMatchObject({ stake: 1747.52, odds: 2, rolloverId: `lad-${tag}`, legs: [{ selection: `${tag} Jokic`, game: 'Nuggets vs Suns' }] });
    for (const b of before) expect(now.find((x) => x.id === b.id)).toEqual(b);

    // the next rung, from the plan
    const row = page.locator(`[data-rollover-id="lad-${tag}"]`);
    await row.getByRole('button', { name: 'Mark Won' }).click();
    const rung = await rungWindow(page);
    await rung.getByTestId('copy-from-bet').click();
    await rung.getByLabel('Search bets to copy').fill(`${tag} pacers`);
    await rung.getByTestId('copy-row').filter({ hasText: 'Planned' }).click();
    await expect(rung.getByLabel('Odds', { exact: true })).toBeFocused();
    await page.keyboard.type('1.8');
    await rung.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(rung).toBeHidden();
    await saved(page);
    expect(await plansOf(request, tag)).toHaveLength(0);
    expect((await betsTagged(request, tag)).find((b) => b.betText === `${tag} Pacers ML`)).toMatchObject({ stake: 3495.04, odds: 1.8, rolloverId: `lad-${tag}` });
    await page.goto('/?tab=planned');
    await expect(page.getByTestId('planned-bet').filter({ hasText: tag })).toHaveCount(0);
  } finally {
    await saved(page);
    await request.delete('/api/ladder-seeds', { data: { id: `lad-${tag}` } });
  }
});

test('a leg on the rung being played: a combination comes as a line per leg; one undo takes them and gives a planned pick back', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} rung`, stake: 50, odds: 2, rolloverId: `lad-${tag}`, ladder: { goalRungs: null, goalAmount: null, taken: false } });
  await createBet(request, { type: 'combination', betText: `${tag} both`, odds: 3, legs: [{ selection: `${tag} Zion`, game: 'Pelicans vs Magic', odds: 1.5 }, { selection: `${tag} Trae`, odds: 2 }] });
  await plan(request, `${tag} Pacers ML`, '2000-01-02');
  await page.goto('/ladders');
  const box = page.getByTestId('add-leg-form');
  const copy = async (text: string) => {
    await box.getByTestId('copy-from-bet').click();
    // the ladder's own rung is not offered
    await box.getByLabel('Search bets to copy').fill(tag);
    await box.getByTestId('copy-row').filter({ hasText: text }).click();
  };
  await box.getByTestId('copy-from-bet').click();
  await box.getByLabel('Search bets to copy').fill(tag);
  await expect(box.getByTestId('copy-row')).toHaveCount(2);
  await box.getByTestId('copy-from-bet').click();
  await copy('both');
  await expect(box.getByLabel('New leg 2', { exact: true })).toHaveValue(`${tag} Trae`);
  await expect(box.getByLabel('New leg odds')).toBeFocused();
  await shot(page, 'legs');
  await page.keyboard.type('1.6');
  await expect(box.getByTestId('add-leg-preview')).toContainText('2.00 → 6.40');
  await box.getByRole('button', { name: 'Add 2 legs' }).click();
  await openRungs(page);
  await expect(page.getByTestId('leg-row').filter({ hasText: tag })).toHaveCount(3);
  await copy('Pacers');
  await box.getByLabel('New leg odds').fill('1.5');
  await box.getByRole('button', { name: 'Add leg' }).click();
  await saved(page);
  const rung = async () => (await betsTagged(request, tag)).find((b) => b.rolloverId)!;
  expect((await rung()).legs.map((l) => [l.game, l.odds])).toEqual([['', 2], ['Pelicans vs Magic', 1.6], ['', 2], ['', 1.5]]);
  expect(await plansOf(request, tag)).toHaveLength(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  await saved(page);
  expect((await rung()).legs).toHaveLength(3);
  expect(await plansOf(request, tag)).toHaveLength(1);
});
