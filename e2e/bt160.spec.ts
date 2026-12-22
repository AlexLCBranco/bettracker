// BT-160: every bet row says LIVE or PRE. A split of a dutch may leave it to the dutch's own line, when all are the same.
import type { Page } from '@playwright/test';
import { createBet, expect, test } from './helpers';

/** The bet rows drawn, and those with no tag of their own nor on their dutch's line. */
const tags = (page: Page) =>
  page.locator('[data-testid=bet-table]').evaluateAll((tables) => {
    const has = (r: Element | null | undefined) => !!r?.querySelector('[data-testid=live-tag], [data-testid=pre-tag]');
    const rows = tables.flatMap((t) => [...t.querySelectorAll('tr[data-bet-id]')]);
    const head = (r: Element) => r.getAttribute('data-split-of') && document.querySelector(`tr[data-dutch-id="${r.getAttribute('data-split-of')}"]`);
    return { ids: rows.map((r) => r.getAttribute('data-bet-id')!), untagged: rows.filter((r) => !has(r) && !has(head(r) || null)).map((r) => `${r.getAttribute('data-bet-id')} ${r.textContent}`) };
  });

test('BT-160: every row on Today, All, Open, Settled and Banked shows LIVE or PRE', async ({ page, request, tag }) => {
  await page.goto('/');
  const [today, yesterday] = await page.evaluate(() => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = new Date(Date.now() - 5 * 3600_000);
    return [iso(t), iso(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1, 12))];
  });
  const add = (name: string, over: Record<string, unknown> = {}) => createBet(request, { betText: `${tag} ${name}`, placedDate: today, gameDate: today, legs: [{ selection: `${tag} ${name}`, odds: 2 }], ...over });
  const live = { situation: 'live' };
  const pre = { situation: 'pregame' };
  const won = { result: 'won' };
  const combo = { type: 'combination', odds: 4, legs: [{ selection: `${tag} x`, odds: 2 }, { selection: `${tag} y`, odds: 2 }] };
  const made = {
    livePending: await add('live', live),
    prePending: await add('pre', pre),
    unsaid: await add('unsaid'),
    liveWon: await add('live won', { ...live, ...won }),
    preLost: await add('pre lost', { ...pre, result: 'lost' }),
    combo: await add('combo', { ...live, ...combo }),
    finishing: await add('finishing', { ...pre, placedDate: yesterday }),
    // a dutch all live, a mixed one, a shot of one bet, one of two mixed bets, a ladder
    same1: await add('same a', { ...live, dutchId: `ds-${tag}` }),
    same2: await add('same b', { ...live, dutchId: `ds-${tag}` }),
    mixed1: await add('mixed a', { ...live, dutchId: `dm-${tag}` }),
    mixed2: await add('mixed b', { ...pre, dutchId: `dm-${tag}` }),
    banked: await add('banked', { ...live, ...won, rolloverId: `r1-${tag}`, banked: true }),
    shot1: await add('shot a', { ...live, ...won, rolloverId: `r2-${tag}`, banked: true }),
    shot2: await add('shot b', { ...pre, rolloverId: `r2-${tag}` }),
    rung: await add('rung', { ...pre, rolloverId: `l-${tag}`, ladder: {} }),
  };
  await page.reload();
  await page.getByLabel('Search bets').fill(tag);
  await page.getByLabel('Search bets').blur();

  const settled = [made.liveWon, made.preLost];
  const expected: [RegExp, { id: string }[]][] = [
    [/^Today/, Object.values(made)],
    [/^All/, Object.values(made)],
    [/^Open/, Object.values(made).filter((b) => !settled.includes(b) && b !== made.banked)],
    [/^Settled/, settled],
    [/^Banked/, [made.banked]],
  ];
  for (const [tab, bets] of expected) {
    await page.getByRole('tab', { name: tab }).click();
    // every one of them is drawn, so none is missed by the check below
    await expect.poll(async () => (await tags(page)).ids.sort(), String(tab)).toEqual(bets.map((b) => b.id).sort());
    expect((await tags(page)).untagged, String(tab)).toEqual([]);
  }

  // the word is the bet's own
  await page.getByRole('tab', { name: /^All/ }).click();
  const row = (b: { id: string }) => page.locator(`[data-bet-id="${b.id}"]`);
  await expect(row(made.livePending).getByTestId('live-tag')).toHaveText('LIVE');
  await expect(row(made.prePending).getByTestId('pre-tag')).toHaveText('PRE');
  await expect(row(made.unsaid).getByTestId('pre-tag')).toHaveText('PRE');
  // a dutch says it once when its splits agree, on each split when they do not
  await expect(page.locator(`[data-dutch-id="ds-${tag}"]`).getByTestId('live-tag')).toHaveCount(1);
  await expect(row(made.same1).getByTestId('live-tag')).toHaveCount(0);
  await expect(row(made.mixed1).getByTestId('live-tag')).toHaveCount(1);
  await expect(row(made.mixed2).getByTestId('pre-tag')).toHaveCount(1);
});
