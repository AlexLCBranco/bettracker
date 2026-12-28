// BT-268: every date box has "‹" and "›": the day before and after.
import type { Locator, Page } from '@playwright/test';
import { betsTagged, createBet, expect, saved, test } from './helpers';

/** The arrows of the date box with this name. */
const arrow = (scope: Locator, name: string, title: 'Day before' | 'Day after') => scope.getByTestId('date-field').filter({ has: scope.page().getByRole('textbox', { name, exact: true }) }).getByRole('button', { name: title });

/** No date box on screen cuts the widest date. */
async function wholeDates(scope: Locator | Page) {
  const boxes = scope.getByTestId('date-field').getByRole('textbox');
  expect(await boxes.count()).toBeGreaterThan(0);
  for (const box of await boxes.all()) {
    const was = await box.inputValue();
    await box.fill('28/08/2028');
    expect(await box.evaluate((el: HTMLInputElement) => el.clientWidth - el.scrollWidth), (await box.getAttribute('aria-label'))!).toBeGreaterThanOrEqual(0);
    await box.fill(was);
  }
}

test('BT-268: Game date › twice is two days later, in the bet form and in the dutch form; the form keeps its place', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Full form' }).click();
  const form = page.getByRole('dialog', { name: 'New bet' });
  const box = form.getByRole('textbox', { name: 'Game date', exact: true });
  await box.fill('30/12/2026');
  await arrow(form, 'Game date', 'Day after').click();
  await arrow(form, 'Game date', 'Day after').click();
  await expect(box).toHaveValue('01/01/2027');
  await arrow(form, 'Placed date', 'Day before').click();
  await expect(box).toHaveValue('01/01/2027');
  // the caption goes to the box, never to an arrow; the arrows are the box's height, on its row
  await form.getByText('Game date', { exact: true }).click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('01/01/2027');
  const [b, a, s] = await Promise.all([box, arrow(form, 'Game date', 'Day before'), form.getByLabel('Situation', { exact: true })].map(async (l) => (await l.boundingBox())!));
  expect([a!.height, a!.y]).toEqual([b!.height, b!.y]);
  expect(Math.abs(b!.y - s!.y)).toBeLessThan(1);
  await wholeDates(form);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-268.png` });
  await page.keyboard.press('Escape');

  await page.goto('/betting-tool');
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Total stake').fill('100');
  for (const i of [1, 2]) {
    await page.getByLabel(`Selection ${i} name`).fill(`pick ${i}`);
    await page.getByLabel(`Selection ${i} odds`).fill('3');
  }
  await page.getByRole('button', { name: 'Log as bets' }).click();
  const dutch = page.getByRole('dialog', { name: 'Log dutch' });
  const day = dutch.getByRole('textbox', { name: 'Game date', exact: true });
  await day.fill('27/02/2027');
  await arrow(dutch, 'Game date', 'Day after').click();
  await arrow(dutch, 'Game date', 'Day after').click();
  await expect(day).toHaveValue('01/03/2027');
  await wholeDates(dutch);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-268b.png` });
});

test('BT-268: a game date edited in a row: an arrow keeps the box open, Enter saves', async ({ page, request, tag }) => {
  // a row says its game date only when it is not its header's: a dutch split
  const dutchId = `${tag}-d`;
  await createBet(request, { dutchId, gameDate: '2000-01-03', legs: [{ selection: `${tag} Home`, odds: 2 }] });
  const split = await createBet(request, { dutchId, gameDate: '2000-01-31', legs: [{ selection: `${tag} Away`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  const row = page.locator(`[data-bet-id="${split.id}"]`);
  await row.getByTestId('game-date').getByRole('button', { name: 'Edit Game date' }).dblclick();
  await arrow(row, 'Game date', 'Day after').click();
  await expect(row.getByRole('textbox', { name: 'Game date' })).toHaveValue('01/02/2000');
  await page.keyboard.press('Enter');
  await saved(page);
  expect((await betsTagged(request, tag)).find((b) => b.id === split.id)!.gameDate).toBe('2000-02-01');
});

test('BT-268: a PP batch’s Placed date saves on the arrow; the filters and a mission have arrows too', async ({ page, request, tag }) => {
  const res = await request.post('/api/pp', { data: { name: tag, placedDate: '2000-01-01', book: tag, money: 'hypothetical', legs: [], tickets: [], stake: 0.5, size: 'micro' } });
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  try {
    await page.goto(`/pp/${id}`);
    await page.getByTestId('edit-toggle').click();
    const fields = page.getByTestId('batch-fields');
    const placed = async () => ((await (await request.get('/api/pp')).json()) as { id: string; placedDate: string }[]).find((b) => b.id === id)!.placedDate;
    await arrow(fields, 'Placed date', 'Day before').click();
    await expect(fields.getByRole('textbox', { name: 'Placed date' })).toHaveValue('31/12/1999');
    await arrow(fields, 'Placed date', 'Day before').click();
    await expect.poll(placed).toBe('1999-12-30');
  } finally {
    expect((await request.delete(`/api/pp/${id}`)).ok()).toBe(true);
  }

  await page.goto('/');
  await page.getByRole('button', { name: 'Filters' }).click();
  await wholeDates(page);
  await arrow(page.locator('main'), 'From date', 'Day after').click();
  await expect(page.getByLabel('From date')).toHaveValue(/^\d\d\/\d\d\/\d{4}$/);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-268c.png` });

  await page.goto('/missions');
  await page.getByRole('button', { name: /new mission/i }).first().click();
  await wholeDates(page);
  await arrow(page.locator('body'), 'Start', 'Day after').click();
});
