// BT-89: a rollover's row starts with a "Rollover" tag, then its bets joined by " + ", never cut.
import { createBet, expect, test } from './helpers';

test('BT-89: the row says Rollover, then bet 1 + bet 2, and the columns stay put', async ({ page, request, tag }) => {
  const ro = `${tag}-ro`.replace(/[^A-Za-z0-9_-]/g, '');
  const long = `${tag} second leg with a very long text that has to wrap onto the next line instead of being cut short`;
  await createBet(request, { betText: `${tag} first`, stake: 100, odds: 1.6, result: 'won', money: 'real', rolloverId: ro, banked: true });
  await createBet(request, { betText: long, stake: 160, odds: 1.5, money: 'real', rolloverId: ro });
  const solo = await createBet(request, { betText: `${tag} solo`, stake: 10, odds: 2 });
  await page.goto('/?tab=all');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const row = page.locator(`[data-rollover-id="${ro}"]`);
  await expect(row.getByTestId('rollover-tag')).toHaveText('Rollover');
  await expect(row.getByTestId('rollover-name')).toHaveText(`${tag} first + ${long}`);
  await expect(row.getByTestId('type')).toHaveText('×2');
  // the tag first, the name after it; the long name wraps instead of being cut
  const t = (await row.getByTestId('rollover-tag').boundingBox())!;
  const lines = await row.getByTestId('rollover-name').evaluate((e) => [...e.getClientRects()].map((r) => ({ x: r.x, y: r.y, h: r.height })));
  // its first line starts right after the tag, on the tag's line; the rest wraps under it
  expect(lines[0]!.x).toBeGreaterThan(t.x + t.width - 1);
  expect(Math.abs(lines[0]!.y + lines[0]!.h / 2 - (t.y + t.height / 2))).toBeLessThan(6);
  expect(lines.length).toBeGreaterThan(1);
  expect(await row.getByTestId('rollover-name').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);

  // the columns sit where a plain bet's do
  const soloRow = page.locator(`[data-bet-id="${solo.id}"]`);
  for (const col of ['stake', 'odds', 'profit', 'result']) {
    const a = (await row.locator(`[data-col="${col}"]`).boundingBox())!;
    const b = (await soloRow.locator(`[data-col="${col}"]`).boundingBox())!;
    expect(Math.round(a.x)).toBe(Math.round(b.x));
    expect(Math.round(a.width)).toBe(Math.round(b.width));
  }
});
