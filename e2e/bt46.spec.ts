// BT-46: each day header has a whiteboard mark that opens that day's gauntlet page. No test opens it.
import { createBet, expect, test } from './helpers';

test('day header: Board mark with the day in its address, on one line', async ({ page, request, tag }) => {
  await createBet(request, { placedDate: '2000-01-01', gameDate: '2000-01-03', betText: `${tag} x`, legs: [{ selection: `${tag} x`, odds: 2 }] });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  // the header's own date is the game date, not the day the bet was placed
  const header = page.locator('[data-testid=day-header][data-date="2000-01-03"]');
  const board = header.getByTestId('day-link-board');
  await expect(board).toHaveAttribute('href', 'https://gauntlet-home.vercel.app/?date=2000-01-03');
  await expect(board).toHaveAttribute('target', '_blank');
  await expect(board).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(board).toHaveAttribute('title', 'Whiteboard, 03/01');
  // same line and height as the marks beside it
  const a = (await board.boundingBox())!;
  const b = (await header.getByTestId('day-link-football').boundingBox())!;
  expect(a.y).toBe(b.y);
  expect(a.height).toBe(b.height);
  expect((await header.boundingBox())!.height).toBeLessThan(60); // BT-151: the day band's one height
});
