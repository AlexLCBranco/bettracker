// BT-241: the Ladders page is about the ladder alive: its money, rungs, climb and Take at the left, its next rung typed at the right.
import type { Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

const goal = { goalRungs: null, goalAmount: 1000, taken: false };
const planned = (tag: string) => [
  { id: `${tag}-p1`, selection: `${tag} Bulls ML`, odds: 1.5, date: '2000-01-05' },
  { id: `${tag}-p2`, selection: `${tag} Heat ML`, odds: 2, date: '2000-01-05' },
];
const form = (page: Page) => page.getByTestId('rung-form');
const shot = async (page: Page, name: string) => process.env.SHOT && page.screenshot({ path: `${process.env.SHOT}-241-${name}.png`, fullPage: true });
const steps = (page: Page) => page.getByTestId('climb-step').evaluateAll((els) => els.map((e) => `${e.dataset.kind} ${e.dataset.amount}`));
const chain = async (request: Parameters<typeof createBet>[0], tag: string, id = `la-${tag}`, plan = true) => {
  const ladder = { ...goal, ...(plan ? { planned: planned(tag) } : {}) };
  await createBet(request, { betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: id, ladder, legs: [{ sport: 'Basketball', game: 'Lakers vs Suns', selection: `${tag} one` }] });
  await createBet(request, { betText: `${tag} two`, stake: 100, odds: 2, result: 'won', gameDate: '2000-01-02', rolloverId: id, ladder, legs: [{ sport: 'Basketball', game: 'Nets vs Hawks', selection: `${tag} two` }] });
};
const strip = (b: Record<string, unknown>) => {
  const { id, createdAt, updatedAt, rolloverId, legs, ...rest } = b;
  void [id, createdAt, updatedAt, rolloverId];
  return { ...rest, legs: (legs as Record<string, unknown>[]).map(({ id: l, ...x }) => (void l, x)) };
};

test('BT-241: two columns, the climb follows what is typed, and Place rung saves it with its picks off the plan', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await chain(request, tag);
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  await expect(page.getByTestId('stage-money')).toHaveText(/^R\$\s200,00/);
  await expect(page.getByTestId('ladders-open').getByTestId('result').first()).toHaveText(/^Alive R\$\s200,00$/);
  const [left, right] = [(await page.getByTestId('ladders-open').boundingBox())!, (await page.getByTestId('next-rung-column').boundingBox())!];
  expect(right.x).toBeGreaterThan(left.x + left.width);
  expect(Math.abs(right.y - left.y)).toBeLessThan(2);
  // a line per rung; its arrow opens it
  await expect(page.locator('tr[data-rung]')).toHaveCount(2);
  await expect(page.getByTestId('ladders-open').locator('[data-bet-id]')).toHaveCount(2);
  for (const h of await page.locator('tr[data-rung]').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().height))) expect(h).toBeLessThan(40);
  await expect(page.getByTestId('take')).toHaveText(/^Take R\$\s200,00$/);
  await expect(page.getByTestId('place-rung')).toHaveText('Place rung 3');
  await expect(form(page).getByTestId('make-dutch')).toBeVisible();
  expect(await steps(page)).toEqual(['start 50', 'done 100', 'done 200']);
  await shot(page, 'open');

  // one leg is the price; a second multiplies it; the dotted step follows
  await form(page).getByLabel('Leg 1 selection').fill(`${tag} Spurs ML`);
  await form(page).getByLabel('Leg 1 odds').fill('1.5');
  await expect(page.getByTestId('rung-pays')).toHaveText(/R\$\s300,00/);
  await expect.poll(() => steps(page)).toEqual(['start 50', 'done 100', 'done 200', 'next 300']);
  await page.getByTestId('rung-picks').getByRole('button', { name: 'Heat ML' }).click();
  await expect(form(page).getByLabel('Leg 2 selection')).toHaveValue(`${tag} Heat ML`);
  await expect(page.getByTestId('rung-pays')).toHaveText(/R\$\s600,00/);
  await expect.poll(async () => (await steps(page)).at(-1)).toBe('next 600');
  await shot(page, 'typed');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByTestId('place-rung').click();
  await expect(page.getByTestId('next-rung-column')).toContainText('being played');
  await saved(page);
  const bets = await betsTagged(request, tag);
  const made = bets.find((b) => b.result === 'pending')!;
  expect(made).toMatchObject({ stake: 200, odds: 3, type: 'combination', rolloverId: `la-${tag}` });
  for (const b of bets) expect((b.ladder as { planned?: { id: string }[] }).planned?.map((p) => p.id)).toEqual([`${tag}-p1`]);
  // legs typed on the rung being played move the step too
  await page.getByLabel('New leg', { exact: true }).fill(`${tag} Kings ML`);
  await page.getByLabel('New leg odds').fill('2');
  await expect.poll(async () => (await steps(page)).at(-1)).toBe('playing 1200');
  await shot(page, 'playing');
});

test('BT-241: Place rung saves what the window saves; "More…" opens it with the typed legs, and closing it keeps them', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await chain(request, tag, `la-${tag}`, false);
  await chain(request, tag, `lb-${tag}`, false);
  const type = async (at: ReturnType<Page['locator']>) => {
    for (const [i, name, odds] of [[1, 'Spurs ML', '1.5'], [2, 'Heat ML', '1.8']] as const) {
      await at.getByLabel(`Leg ${i} selection`).fill(`${tag} ${name}`);
      await at.getByLabel(`Leg ${i} odds`).fill(odds);
    }
  };
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  await type(form(page));
  await page.getByTestId('rung-more').click();
  const box = page.getByRole('dialog', { name: 'Add ladder rung' });
  await expect(box.getByLabel('Leg 2 selection')).toHaveValue(`${tag} Heat ML`);
  await expect(box.getByLabel('Odds', { exact: true })).toHaveValue('2.7');
  await expect(box.getByLabel('Stake')).toHaveValue('200');
  // what was typed on the page is his: a copy over it asks first
  let asked = '';
  page.once('dialog', (d) => ((asked = d.message()), void d.dismiss()));
  await box.getByTestId('copy-from-bet').click();
  await box.getByLabel('Search bets to copy').fill(`${tag} one`);
  await box.getByTestId('copy-row').first().click();
  expect(asked).toBe('Replace what you typed?');
  await expect(box.getByLabel('Leg 2 selection')).toHaveValue(`${tag} Heat ML`);
  await page.keyboard.press('Escape');
  await box.getByRole('button', { name: 'Cancel' }).click();
  await expect(box).toHaveCount(0);
  await expect(form(page).getByLabel('Leg 1 selection')).toHaveValue(`${tag} Spurs ML`);
  await page.getByTestId('place-rung').click();
  await expect(page.getByTestId('next-rung-column')).toContainText('being played');

  // the other ladder, from the switch, through the window
  await page.getByTestId('stage-switch').locator(`[data-stage="rollover:lb-${tag}"]`).click();
  await page.keyboard.press('a');
  await box.getByLabel('Type').selectOption('combination');
  await type(box);
  await box.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(box).toHaveCount(0);
  await saved(page);
  const [a, b] = (await betsTagged(request, tag)).filter((x) => x.result === 'pending');
  expect(a!.rolloverId).not.toBe(b!.rolloverId);
  expect(strip(a as never)).toEqual(strip(b as never));
});

test('BT-241: one leg is saved as a solo; no ladder alive offers one; a finished ladder is a line that opens', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  await chain(request, tag, `la-${tag}`, false);
  await page.goto(`/ladders?sel=rollover:la-${tag}`);
  await form(page).getByLabel('Leg 1 selection').fill(`${tag} Spurs ML`);
  await form(page).getByLabel('Leg 1 odds').fill('1.5');
  await page.getByTestId('place-rung').click();
  await expect(page.getByTestId('next-rung-column')).toContainText('being played');
  await saved(page);
  const made = (await betsTagged(request, tag)).find((b) => b.result === 'pending')!;
  expect(made).toMatchObject({ type: 'solo', stake: 200, odds: 1.5, betText: `${tag} Spurs ML` });
  await page.getByTestId('ladders-open').getByTestId('rollover-row').getByLabel('Mark Lost').click();
  await saved(page);
  const line = page.locator(`[data-testid="finished-ladder"][data-ladder="la-${tag}"]`);
  await expect(line).toContainText('Dead');
  await expect(page.getByTestId('start-new-ladder')).toBeVisible();
  await expect(page.getByTestId('ladders-open')).toHaveCount(0);
  await expect(line.getByTestId('rollover-row')).toBeVisible();
  await shot(page, 'none');
  await line.getByTestId('finished-line').click();
  await expect(line.getByTestId('rollover-row')).toHaveCount(0);
  await line.getByTestId('finished-line').click();
  await expect(line.getByTestId('rollover-row')).toBeVisible();
  await page.getByTestId('start-new-ladder').click();
  await expect(page.getByRole('dialog', { name: 'New ladder' })).toBeVisible();
});

test('BT-241: a ladder waiting for its first bet has the same columns, with rung 1', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1900, height: 870 });
  const id = `lw-${tag}`;
  expect((await request.put('/api/ladder-seeds', { data: { id, amount: 80, money: 'real', book: '', source: null, goalRungs: null, goalAmount: 500, createdAt: new Date().toISOString() } })).ok()).toBe(true);
  await page.goto(`/ladders?sel=rollover:${id}`);
  await expect(page.getByTestId('stage-waiting').getByTestId('stage-money')).toHaveText(/^R\$\s80,00$/);
  await form(page).getByLabel('Leg 1 selection').fill(`${tag} Spurs ML`);
  await form(page).getByLabel('Leg 1 odds').fill('2');
  await expect(page.getByTestId('rung-pays')).toHaveText(/R\$\s160,00/);
  await shot(page, 'waiting');
  await expect(page.getByTestId('place-rung')).toHaveText('Place rung 1');
  await page.getByTestId('place-rung').click();
  await expect(page.getByTestId('ladders-open').getByTestId('stage-money')).toHaveText(/^R\$\s80,00/);
  await saved(page);
  expect((await betsTagged(request, tag))[0]).toMatchObject({ rolloverId: id, stake: 80, odds: 2, ladder: { goalAmount: 500 } });
  await request.delete('/api/ladder-seeds', { data: { id } });
});
