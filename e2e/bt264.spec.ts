// BT-264: "Cancel ladder": a ladder that never got going goes, its bets stay as plain bets and say what happened.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, openFinished, rowMenu, saved, test, waitingLadder } from './helpers';

const L = (from: string[]) => ({ goalRungs: null, goalAmount: null, taken: false, from });
const row = (page: Page, id: string) => page.locator(`[data-testid="bet-row"][data-bet-id="${id}"]`);
const shot = async (page: Page, name: string) => void (process.env.SHOT && (await page.screenshot({ path: `${process.env.SHOT}-264-${name}.png` })));
const list = (page: Page) => page.getByTestId('ladders-cancelled');
const openList = async (page: Page) => {
  if ((await page.getByTestId('cancelled-toggle').getAttribute('aria-expanded')) !== 'true') await page.getByTestId('cancelled-toggle').click();
};

test('BT-264: started from a win and cancelled: a plain Won row, and Ctrl+Z brings the ladder back', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const won = await createBet(request, { betText: `${tag} Morant`, stake: 1000, odds: 2.02, result: 'won' });
  await page.goto('/');
  await rowMenu(row(page, won.id), 'Start ladder');
  await saved(page);
  const [on] = await betsTagged(request, tag);
  expect(on!.ladder).not.toBeNull();
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${on!.rolloverId}`)}`);
  const alive = page.getByTestId('ladders-open').filter({ hasText: tag });
  await expect(alive).toBeVisible();
  // the question of "Delete ladder" names the won bet it would take along
  const asked = new Promise<string>((r) => page.once('dialog', (d) => (r(d.message()), void d.dismiss())));
  await rowMenu(alive.getByTestId('rollover-row'), 'Delete ladder');
  expect(await asked).toContain(`This also deletes the won bet it started from (${tag} Morant).`);

  await expect(page.getByTestId('take')).toBeVisible();
  await shot(page, 'alive');
  await page.getByTestId('cancel-ladder').click();
  await expect(alive).toHaveCount(0);
  await expect(page.locator(`[data-ladder="${on!.rolloverId}"][data-testid="finished-ladder"]`)).toHaveCount(0);
  await openList(page);
  const line = page.locator(`[data-testid="cancelled-row"][data-ladder="${on!.rolloverId}"]`);
  await expect(line).toContainText('No bet was placed on it');
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ id: won.id, result: 'won', stake: 1000, rolloverId: null, ladder: null, banked: false });

  await page.keyboard.press('Control+z');
  await expect(alive).toBeVisible();
  await expect(line).toHaveCount(0);
  await saved(page);
  const [back] = await betsTagged(request, tag);
  expect(back).toMatchObject({ rolloverId: on!.rolloverId, ladder: on!.ladder });
  expect(back!.cancelled).toBeUndefined();

  // cancelled from the menu this time; a click on the name in the list opens the bet
  await rowMenu(alive.getByTestId('rollover-row'), 'Cancel ladder');
  await expect(alive).toHaveCount(0);
  await openList(page);
  await line.getByRole('button', { name: `${tag} Morant` }).click();
  await expect(row(page, won.id)).toHaveAttribute('data-selected', 'true');
  await expect(row(page, won.id)).toHaveAttribute('data-tone', 'win');
  await expect(row(page, won.id).getByTestId('cancelled-chip')).toBeVisible();
});

test('BT-264: its first bet cashed out even-ish: both bets stay, the loss is on its row and the story says it', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const id = `ro-${tag}`;
  const won = await createBet(request, { betText: `${tag} Morant`, stake: 1000, odds: 2.02, result: 'won' });
  await request.patch(`/api/bets/${won.id}`, { data: { rolloverId: id, ladder: L([won.id]) } });
  const first = await createBet(request, { betText: `${tag} Duren`, stake: 2020, odds: 1.9, result: 'cash-out', cashout: 1800, rolloverId: id, ladder: L([won.id]) });
  await page.goto(`/ladders?sel=${encodeURIComponent(`rollover:${id}`)}`);
  await openFinished(page, id);
  const ladder = page.locator(`[data-testid="finished-ladder"][data-ladder="${id}"]`);
  await ladder.getByTestId('cancel-ladder').click();
  await expect(ladder).toHaveCount(0);
  await openList(page);
  const line = page.locator(`[data-testid="cancelled-row"][data-ladder="${id}"]`);
  await expect(line).toContainText(/First bet was cashed out Even-ish\s*R\$\s2\.020,00\s*R\$\s1\.800,00/);
  await list(page).scrollIntoViewIfNeeded();
  await shot(page, 'list');
  await saved(page);

  await page.goto(`/?sel=${encodeURIComponent(`bet:${first.id}`)}`);
  const r = row(page, first.id);
  await expect(r).toContainText('Even-ish');
  await expect(r.getByTestId('profit')).toContainText('220,00');
  const story = /^Was a ladder started from .* Morant \(won, paid R\$\s2\.020,00\)\. Its first bet was cashed out Even-ish: R\$\s2\.020,00 in, R\$\s1\.800,00 back, -R\$\s220,00\. Cancelled \d\d\/\d\d\/\d{4}\.$/;
  await expect(r.getByTestId('cancelled-chip')).toHaveAttribute('title', story);
  await r.locator('[data-col=profit]').click();
  const said = page.getByTestId('cancelled-story');
  await expect(said).toHaveText(story);
  await shot(page, 'panel');
  await said.getByRole('button', { name: `${tag} Morant` }).click();
  await expect(row(page, won.id)).toHaveAttribute('data-selected', 'true');
});

test('BT-264: a rung that lost or a cash-out far from even: no Cancel', async ({ page, request, tag }) => {
  for (const [name, over] of [['lost', { result: 'lost' }], ['far', { result: 'cash-out', cashout: 1400 }]] as const) {
    const won = await createBet(request, { betText: `${tag} ${name} start`, stake: 1000, odds: 2, result: 'won', rolloverId: `ro-${tag}-${name}`, ladder: L([]) });
    await request.patch(`/api/bets/${won.id}`, { data: { ladder: L([won.id]) } });
    await createBet(request, { betText: `${tag} ${name} rung`, stake: 2000, odds: 2, rolloverId: `ro-${tag}-${name}`, ladder: L([won.id]), ...over });
  }
  await page.goto('/ladders');
  for (const name of ['lost', 'far']) {
    const id = `ro-${tag}-${name}`;
    await openFinished(page, id);
    const ladder = page.locator(`[data-testid="finished-ladder"][data-ladder="${id}"]`);
    await expect(ladder.getByTestId('cancel-ladder')).toHaveCount(0);
    await ladder.getByTestId('rollover-row').locator('[data-col=profit]').click({ button: 'right' });
    await expect(page.getByRole('menuitem', { name: 'Delete ladder' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Cancel ladder' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test("BT-264: one waiting for its first bet: the dutch's win is ready again, and it is on the list", async ({ page, request, tag }) => {
  for (const n of [1, 2]) await createBet(request, { betText: '', legs: [{ sport: 'NBA', game: '', market: '', selection: `${tag} side ${n}`, odds: 4, result: 'won', actual: '' }], stake: 50, odds: 4, result: 'won', dutchId: `d-${tag}` });
  await page.goto('/ladders');
  const ready = page.getByTestId('ladder-ready').filter({ hasText: tag });
  await ready.getByRole('button', { name: /^Start ladder/ }).first().click();
  const line = waitingLadder(page, tag);
  await expect(line).toBeVisible();
  await expect(ready).toHaveCount(0);
  await line.getByRole('button', { name: 'Cancel ladder' }).click();
  await expect(line).toHaveCount(0);
  await expect(ready.first()).toBeVisible();
  await openList(page);
  await expect(page.getByTestId('cancelled-row').filter({ hasText: tag })).toContainText('No bet was placed on it');
  await page.keyboard.press('Control+z');
  await expect(line).toBeVisible();
});
