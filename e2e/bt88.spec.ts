// BT-88 (BT-112: then its level): a dutch's row starts with "Dutch · Single player" (or Multi player), then its name; the type is said once.
import { createBet, expect, test } from './helpers';

test('BT-88: the Dutch tag with its type, then the name, and the columns stay put', async ({ page, request, tag }) => {
  const leg = (s: string) => [{ selection: s, game: `${tag} Magic @ Cavaliers`, sport: 'NBA', market: '', odds: null, result: 'pending' }];
  const single = `${tag}-s`;
  const multi = `${tag}-m`;
  await createBet(request, { betText: '', dutchId: single, stake: 60, odds: 2, legs: leg('Franz 30 pts') });
  await createBet(request, { betText: '', dutchId: single, stake: 40, odds: 4, legs: leg('Franz 10 ast') });
  await createBet(request, { betText: '', dutchId: multi, stake: 50, odds: 3, legs: leg('Franz 30 pts') });
  await createBet(request, { betText: '', dutchId: multi, stake: 50, odds: 3, legs: leg('Mobley 12 reb') });
  const solo = await createBet(request, { betText: `${tag} solo`, stake: 10, odds: 2 });
  await page.goto('/');
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const row = (id: string) => page.locator(`[data-dutch-id="${id}"]`);
  for (const [id, text, name] of [
    [single, 'Dutch-ish · Single player · Semi level', 'Franz 30 pts or 10 ast'],
    [multi, 'Dutch · Multi player · Semi level', 'Franz 30 pts / Mobley 12 reb'],
  ] as const) {
    const tagEl = row(id).getByTestId('dutch-tag');
    await expect(tagEl).toHaveText(text);
    await expect(row(id).getByTestId('dutch-name')).toHaveText(name);
    await expect(row(id).getByTestId('type')).toHaveText('×2');
    // the tag first, the name right after it on the same line
    const t = (await tagEl.boundingBox())!;
    const n = (await row(id).getByTestId('dutch-name').evaluate((e) => e.getClientRects()[0]!.toJSON()))! as { x: number; y: number; height: number };
    expect(n.x).toBeGreaterThan(t.x + t.width - 1);
    expect(Math.abs(n.y + n.height / 2 - (t.y + t.height / 2))).toBeLessThan(6);
    // the type is no longer a tag of its own on the muted line
    await expect(row(id).getByTestId('bet-sub')).not.toContainText('Single player');
    await expect(row(id).getByTestId('bet-sub')).not.toContainText('Multi player');
    await expect(row(id).getByTestId('bet-sub')).toContainText('Magic @ Cavaliers');
  }

  // a click on the type still turns it to the other
  await row(multi).getByTestId('dutch-type-chip').click();
  await expect(row(multi).getByTestId('dutch-tag')).toHaveText('Dutch · Single player · Semi level');

  // a long name wraps after the tag: its first line stays beside the tag
  const long = 'Franz thirty points or ten assists or maybe a triple double on a very long night in Cleveland against Mobley';
  await row(multi).getByTestId('dutch-name').dblclick();
  await page.getByRole('textbox', { name: 'Dutch name' }).fill(long);
  await page.getByRole('textbox', { name: 'Dutch name' }).press('Enter');
  await expect(row(multi).getByTestId('dutch-name')).toHaveText(long);
  const t = (await row(multi).getByTestId('dutch-tag').boundingBox())!;
  const lines = await row(multi).getByTestId('dutch-name').evaluate((e) => [...e.getClientRects()].map((r) => ({ x: r.x, y: r.y, h: r.height })));
  expect(lines.length).toBeGreaterThan(1);
  expect(lines[0]!.x).toBeGreaterThan(t.x + t.width - 1);
  expect(Math.abs(lines[0]!.y + lines[0]!.h / 2 - (t.y + t.height / 2))).toBeLessThan(6);

  // the columns sit where a plain bet's do
  const soloRow = page.locator(`[data-bet-id="${solo.id}"]`);
  for (const col of ['stake', 'odds', 'profit', 'result']) {
    const a = (await row(single).locator(`[data-col="${col}"]`).boundingBox())!;
    const b = (await soloRow.locator(`[data-col="${col}"]`).boundingBox())!;
    expect(Math.round(a.x)).toBe(Math.round(b.x));
    expect(Math.round(a.width)).toBe(Math.round(b.width));
  }
});
