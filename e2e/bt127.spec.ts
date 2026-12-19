// BT-127: on a batch's Tickets tab each leg's border says its tier, with a key above the list; the result still shows.
import { expect, test } from './helpers';

test("BT-127: leg borders carry the tier, the key lists the tiers in use, results still show", async ({ page, request, tag }) => {
  const tiers = [
    { id: 'mm', name: 'Lock' }, // renamed
    { id: 'major', name: 'Major' },
    { id: 'major2', name: 'Major 2' },
    { id: 'major3', name: 'Major 3' }, // only in the pool
    { id: 'shot', name: 'PP shot' },
  ];
  const legs = [
    { id: 'a', selection: `${tag} A`, odds: 2, tier: 'mm', result: 'won' },
    { id: 'b', selection: `${tag} B`, odds: 2, tier: 'major', result: 'lost' },
    { id: 'c', selection: `${tag} C`, odds: 2, tier: 'major2' },
    { id: 'd', selection: `${tag} D`, odds: 2, tier: 'major3' },
    { id: 'e', selection: `${tag} E`, odds: 3, tier: 'shot', result: 'void' },
    { id: 'f', selection: `${tag} F`, odds: 3, tier: 'shot' },
  ];
  const tickets = [
    { id: 't1', number: 1, legIds: ['a', 'b', 'e'] },
    { id: 't2', number: 2, legIds: ['a', 'c', 'f'] },
  ];
  const res = await request.post('/api/pp', { data: { name: `${tag} tiers`, placedDate: '2000-01-01', book: tag, stake: 2, money: 'real', tiers, legs, tickets } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/pp/${id}`);
  await page.getByRole('tab', { name: /Tickets/ }).click();
  const items = page.getByTestId('tier-key-item');
  await expect(items).toHaveText(['Lock', 'Major', 'Major 2', 'PP shot']);

  const border = (l: ReturnType<typeof page.locator>) => l.evaluate((e) => getComputedStyle(e).borderTopColor);
  const keyColour = new Map<string, string>();
  for (const name of ['Lock', 'Major', 'Major 2', 'PP shot']) keyColour.set(name, await border(page.locator(`[data-testid="tier-key-item"][data-tier="${name}"] > span`)));
  expect(new Set(keyColour.values()).size).toBe(4);

  const chip = (pp: number, s: string) => page.locator(`[data-testid="ticket"][data-number="${pp}"]`).getByTestId('ticket-leg').filter({ hasText: `${tag} ${s}` });
  for (const [pp, s, tier, result] of [
    [1, 'A', 'Lock', 'won'],
    [1, 'B', 'Major', 'lost'],
    [1, 'E', 'PP shot', 'void'],
    [2, 'C', 'Major 2', 'pending'],
    [2, 'F', 'PP shot', 'pending'],
  ] as const) {
    const c = chip(pp, s);
    await expect(c).toHaveAttribute('data-tier', tier);
    await expect(c).toHaveAttribute('data-result', result);
    await expect(c).toHaveAttribute('title', new RegExp(`· ${tier} · ${result} ·`));
    expect(await border(c)).toBe(keyColour.get(tier));
  }
  // the result is the fill: won, lost and pending all differ
  const fill = (l: ReturnType<typeof page.locator>) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(new Set([await fill(chip(1, 'A')), await fill(chip(1, 'B')), await fill(chip(2, 'C'))]).size).toBe(3);

  // the key is the whole batch's: a filter that hides PPs leaves it as it is
  await chip(1, 'E').click();
  await expect(page.getByTestId('ticket')).toHaveCount(1);
  await expect(items).toHaveCount(4);
});
