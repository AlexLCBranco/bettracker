// BT-150: the numbers sit near the names on a wide screen, nothing is cut on a narrow one, a no-brainer is yellow all across.
import { createBet, expect, saved, test } from './helpers';

for (const width of [1880, 1280])
  test(`BT-150: at ${width}px the stake follows the text and no cell is cut`, async ({ page, request, tag }) => {
    await page.setViewportSize({ width, height: 900 });
    const d = `du-${tag}`;
    const day = { placedDate: '2000-01-01', gameDate: '2000-01-01' };
    // the widest real row: a combination dutch (a leg in common), labelled, still to settle
    for (const [i, s] of ['Jokic 10+ rebounds', 'Jokic 12+ assists'].entries())
      await createBet(request, { ...day, dutchId: d, type: 'combination', odds: 3 + i, stake: 1230, label: `${tag} against his old team`, betText: `${tag} ${s} + Nuggets moneyline`, legs: [{ sport: 'NBA', game: 'Denver Nuggets vs Los Angeles Lakers', market: 'Player props', selection: s, odds: 1.8 }, { sport: 'NBA', game: 'Denver Nuggets vs Los Angeles Lakers', market: 'Moneyline', selection: 'Nuggets moneyline', odds: 2 }] });
    const shot = await createBet(request, { ...day, betText: `${tag} banked`, stake: 1000, odds: 1.5, result: 'won', rolloverId: `ro-${tag}`, banked: true });
    const cashed = await createBet(request, { ...day, betText: `${tag} cashed`, stake: 1000, odds: 2, result: 'cash-out', cashout: 1400 });
    const won = await createBet(request, { ...day, betText: `${tag} won`, stake: 1000, odds: 2, result: 'won' });
    const nb = await createBet(request, { ...day, betText: `${tag} sure thing`, stake: 10, odds: 2, noBrainer: true });
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    const dutch = page.locator(`[data-dutch-id="${d}"]`);
    await expect(dutch).toBeVisible();

    const gap = await page.getByTestId('bet-table').evaluate((table) => {
      let right = 0;
      for (const el of table.querySelectorAll('[data-testid=bet-text], [data-testid=bet-sub]')) {
        const r = document.createRange();
        r.selectNodeContents(el);
        for (const q of r.getClientRects()) right = Math.max(right, q.right);
      }
      return table.querySelector('[data-col=stake]')!.getBoundingClientRect().left - right;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(140);

    // every cell shows all it holds, its buttons included, on a row pointed at or not; nothing ends in "…"
    const cells = await page.locator('[data-testid=bet-table] tr[data-key] td').evaluateAll((tds) =>
      tds.flatMap((td) => {
        const box = td.getBoundingClientRect();
        const out = [...td.querySelectorAll('button, a, [data-testid=result], [data-testid=bet-sub]')].filter((e) => !e.closest('[data-testid=woulda-keys], tr[data-nested] > td:first-child')).filter((e) => {
          const r = e.getBoundingClientRect();
          return r.left < box.left - 1 || r.right > box.right + 1 || r.bottom > box.bottom + 1;
        });
        const dots = [...td.querySelectorAll('*')].some((e) => getComputedStyle(e).textOverflow === 'ellipsis');
        // (a dutch split's legs arrow, beside its bracket, and the W / L beside a cash-out's pill reach over their own cell on purpose)
        const wide = !(td as HTMLTableCellElement).matches('tr[data-nested] > :first-child, :has([data-testid=woulda-keys])') && td.scrollWidth > td.clientWidth + 1;
        return wide || out.length || dots ? [`${td.closest('tr')!.dataset.key} ${td.dataset.col ?? (td as HTMLTableCellElement).cellIndex}: ${td.textContent}`] : [];
      }),
    );
    expect(cells).toEqual([]);
    expect(await page.getByTestId('bet-table').evaluate((t) => t.getBoundingClientRect().right <= document.documentElement.clientWidth)).toBe(true);

    // the pending combination dutch has all five settle buttons, and "+ label"
    for (const name of ['none won', 'all won', 'pick winners', 'shared leg lost', 'void all']) await expect(dutch.getByRole('button', { name: `Dutch: ${name}` })).toBeVisible();
    await dutch.hover();
    await expect(dutch.getByTestId('annotate')).toHaveText('+ label');

    // the columns line up on every row
    const rows = [dutch, ...[shot, cashed, won, nb].map((b) => page.locator(`[data-bet-id="${b.id}"]`))];
    for (const col of ['stake', 'odds', 'profit', 'result']) {
      const xs = await Promise.all(rows.map((r) => r.locator(`[data-col=${col}]`).evaluate((e) => Math.round(e.getBoundingClientRect().left))));
      expect(new Set(xs).size, `${col}: ${xs}`).toBe(1);
    }

    // yellow from the first cell to the last
    const tint = (l: typeof dutch) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
    const cellsOf = page.locator(`[data-bet-id="${nb.id}"] > td`);
    expect(await tint(cellsOf.first())).toBe(await tint(cellsOf.nth(1)));
    expect(await tint(cellsOf.last())).toBe(await tint(cellsOf.nth(1)));
    expect(await tint(cellsOf.nth(1))).not.toBe(await tint(page.locator(`[data-bet-id="${won.id}"] > td`).nth(1)));
    await page.screenshot({ path: `test-results/bt150-${width}.png` });

    // the cash-out box fits its column too
    await page.locator(`[data-bet-id="${nb.id}"]`).getByTestId('cashout-button').click();
    const box = (await page.getByTestId('cashout-box').boundingBox())!;
    const cell = (await cellsOf.last().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(cell.x);
    await saved(page);
  });

// CI (Linux) draws "✕" and "…" wider than Windows does: the five settle buttons were one group that could not wrap.
test('BT-150: with a slightly wider font a dutch’s settle buttons go on a second line, not out of their cell', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const d = `du-${tag}`;
  for (const s of ['Jokic 10+ rebounds', 'Jokic 12+ assists'])
    await createBet(request, { placedDate: '2000-01-01', gameDate: '2000-01-01', dutchId: d, type: 'combination', odds: 3, stake: 10, betText: `${tag} ${s} + Nuggets moneyline`, legs: [{ sport: 'NBA', game: 'Nuggets vs Lakers', market: 'Player props', selection: s, odds: 1.8 }, { sport: 'NBA', game: 'Nuggets vs Lakers', market: 'Moneyline', selection: 'Nuggets moneyline', odds: 2 }] });
  await page.goto('/');
  await page.addStyleTag({ content: '[data-testid=dutch-settle] button { letter-spacing: 1px }' });
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();
  const dutch = page.locator(`[data-dutch-id="${d}"]`);
  const settle = dutch.getByTestId('dutch-settle');
  await expect(settle.getByRole('button')).toHaveCount(5);
  const m = await settle.evaluate((e) => {
    const cell = e.closest('td')!;
    const box = cell.getBoundingClientRect();
    return { over: cell.scrollWidth - cell.clientWidth, out: [...e.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().left < box.left - 1 || b.getBoundingClientRect().right > box.right + 1).map((b) => b.textContent) };
  });
  expect(m.out).toEqual([]);
  expect(m.over).toBeLessThanOrEqual(1);
});
