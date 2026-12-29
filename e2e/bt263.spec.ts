// BT-263: "Chat" beside a ladder's "Board", wherever that is: its messages in SelfChat.
import type { Locator } from '@playwright/test';
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

const ladder = { goalRungs: null, goalAmount: null, taken: false };

/** Chat right after Board, on the same line, with this ladder's address. */
async function sideBySide(where: Locator, id: string) {
  const [board, chat] = [where.getByTestId('ladder-board'), where.getByTestId('ladder-chat')];
  await expect(chat).toHaveCount(1);
  await expect(chat).toBeVisible();
  await expect(chat).toHaveAttribute('href', `https://selfchat.alexlcb.workers.dev/?ramble=${encodeURIComponent(`ladder:${id}`)}`);
  await expect(chat).toHaveAttribute('target', '_blank');
  const [b, c] = [(await board.boundingBox())!, (await chat.boundingBox())!];
  expect(c.x).toBeGreaterThanOrEqual(b.x + b.width);
  expect(c.x - (b.x + b.width)).toBeLessThan(12);
  expect(Math.abs(c.y + c.height / 2 - (b.y + b.height / 2))).toBeLessThan(2);
  return { b, c };
}

test('BT-263: Chat is beside Board on the ladder alive, a finished line and a day card', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const [alive, dead] = [`la-${tag}`, `ld-${tag}`];
  const day = { placedDate: '2000-01-05', gameDate: '2000-01-05' };
  await createBet(request, { ...day, betText: `${tag} one`, stake: 50, odds: 2, result: 'won', rolloverId: alive, ladder });
  await createBet(request, { ...day, betText: `${tag} dead`, stake: 50, odds: 2, result: 'lost', rolloverId: dead, ladder });

  await page.setViewportSize({ width: 1900, height: 870 });
  await page.goto(`/ladders?sel=rollover:${alive}`);
  await sideBySide(page.getByTestId('ladders-open'), alive);
  await sideBySide(page.locator(`[data-testid=finished-ladder][data-ladder="${dead}"]`), dead);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-263-ladders.png`, fullPage: true });

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator('[data-testid=cal-day][data-date="2000-01-05"]').getByTestId('cal-net').click();
  const mine = page.getByTestId('panel-cards').locator('> div').filter({ hasText: `${tag} one` });
  const { b, c } = await sideBySide(mine, alive);
  // in the gap under the card, still
  const card = (await mine.getByTestId('panel-card').boundingBox())!;
  for (const x of [b, c]) {
    expect(x.y).toBeGreaterThanOrEqual(card.y + card.height - 1);
    expect(x.height).toBeLessThanOrEqual(16);
  }
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-263-day.png` });
});

test('BT-263: a ladder waiting for its first bet has it too, and the ladder\'s answer gives the address', async ({ page, request, tag }) => {
  const id = `lw-${tag}`;
  const made = await request.put('/api/ladder-seeds', { data: { id, amount: 40, money: 'real', book: '', source: null, goalRungs: null, goalAmount: null, createdAt: '2000-01-05T12:00:00.000Z' } });
  expect(made.ok()).toBe(true);
  try {
    await page.goto(`/ladders?sel=rollover:${id}`);
    await sideBySide(page.getByTestId('stage-waiting'), id);
    const { ladder: l } = await (await request.get(`/api/ladders?id=${id}`)).json();
    expect(l.chat).toBe(await page.getByTestId('stage-waiting').getByTestId('ladder-chat').getAttribute('href'));
  } finally {
    await request.delete('/api/ladder-seeds', { data: { id } });
  }
});
