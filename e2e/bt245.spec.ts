// BT-245: the Board button of a ladder, on the Ladders page (alive, waiting, finished) and on its day card.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const ladder = { goalRungs: null, goalAmount: null, taken: false };
const url = (id: string) => `https://gauntlet-home.vercel.app/?ladder=${encodeURIComponent(id)}`;

test('BT-245: the Board button opens that ladder\'s board, playing or finished', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const [alive, dead] = [`la-${tag}`, `ld-${tag}`];
  const day = { placedDate: '2000-01-05', gameDate: '2000-01-05' };
  await createBet(request, { ...day, betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: alive, ladder });
  await createBet(request, { ...day, betText: `${tag} dead`, stake: 50, odds: 2, result: 'lost', rolloverId: dead, ladder });
  await createBet(request, { ...day, betText: `${tag} plain`, stake: 50, odds: 2, result: 'won' });

  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto(`/ladders?sel=rollover:${alive}`);
  const head = page.getByTestId('ladders-open').getByTestId('ladder-board');
  await expect(head).toHaveCount(1);
  await expect(head).toBeVisible();
  await expect(head).toHaveAttribute('href', url(alive));
  await expect(head).toHaveAttribute('target', '_blank');
  const line = page.locator(`[data-testid=finished-ladder][data-ladder="${dead}"]`);
  await expect(line.getByTestId('ladder-board')).toHaveAttribute('href', url(dead));
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-245-ladders.png`, fullPage: true });
  // the line still opens, with the one button
  await line.getByTestId('finished-line').click();
  await expect(line).toHaveAttribute('data-open', 'true');
  await expect(line.getByTestId('ladder-board')).toHaveCount(1);

  // the day's cards: under a ladder's, not under a plain bet's; no card grows for it
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  // the middle of the day is "1 ladder death", which opens the ladder (BT-251)
  await page.locator('[data-testid=cal-day][data-date="2000-01-05"]').getByTestId('cal-net').click();
  const cards = page.getByTestId('panel-cards');
  await expect(cards.getByTestId('panel-card')).toHaveCount(3);
  await expect(cards.getByTestId('ladder-board')).toHaveCount(2);
  const mine = cards.locator('> div').filter({ hasText: `${tag} one` });
  const link = mine.getByTestId('ladder-board');
  await expect(link).toHaveAttribute('href', url(alive));
  const [card, at] = [(await mine.getByTestId('panel-card').boundingBox())!, (await link.boundingBox())!];
  expect(at.y).toBeGreaterThanOrEqual(card.y + card.height - 1);
  expect(at.height).toBeLessThanOrEqual(16);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-245-day.png` });
});

test('BT-245: a ladder waiting for its first bet has it too', async ({ page, request, tag }) => {
  const id = `lw-${tag}`;
  const made = await request.put('/api/ladder-seeds', { data: { id, amount: 40, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2000-01-05T12:00:00.000Z' } });
  expect(made.ok()).toBe(true);
  try {
    await page.goto(`/ladders?sel=rollover:${id}`);
    await expect(page.getByTestId('stage-waiting').getByTestId('ladder-board')).toHaveAttribute('href', url(id));
  } finally {
    await request.delete('/api/ladder-seeds', { data: { id } });
  }
});
