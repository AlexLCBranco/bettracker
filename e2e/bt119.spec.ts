// BT-119: a day's panel is a tall drawer: no sideways scroll at 1366 or 1920 px, no card cut, each settled card with its net, the header pinned while the cards scroll; a click outside closes.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('BT-119: the day panel lays out 13 bets with nothing hidden', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const day = { placedDate: '2000-02-16', gameDate: '2000-02-16', money: 'real' };
  const ro = `${tag}-ro`.replace(/[^A-Za-z0-9_-]/g, '');
  const du = `${tag}-du`.replace(/[^A-Za-z0-9_-]/g, '');
  // 13 rows, in the order placed: 10 single bets (3 open), a dutch, a rollover, a cash-out
  const keys: { key: string; open: boolean }[] = [];
  for (let i = 1; i <= 10; i++) {
    const open = i % 4 === 0;
    const long = i % 3 === 0 ? ' with a much longer text so this card wraps onto more lines than the others' : '';
    const b = await createBet(request, { ...day, betText: `${tag} bet ${i}${long}`, stake: 100, odds: 1.5 + i / 10, result: open ? 'pending' : i % 2 ? 'won' : 'lost' });
    keys.push({ key: `bet:${b.id}`, open });
    if (i === 5) {
      for (const n of [1, 2]) await createBet(request, { ...day, dutchId: du, betText: `${tag} split ${n}`, stake: 50, odds: 3, result: n === 1 ? 'won' : 'lost', legs: [{ selection: `${tag} split ${n}`, odds: 3, result: n === 1 ? 'won' : 'lost' }] });
      keys.push({ key: `dutch:${du}`, open: false });
    }
    if (i === 7) {
      await createBet(request, { ...day, betText: `${tag} roll 1`, stake: 100, odds: 1.6, result: 'won', rolloverId: ro, banked: true });
      await createBet(request, { ...day, betText: `${tag} roll 2`, stake: 160, odds: 1.5, result: 'lost', rolloverId: ro });
      keys.push({ key: `rollover:${ro}`, open: false });
    }
  }
  const co = await createBet(request, { ...day, betText: `${tag} cashed`, stake: 100, odds: 2, result: 'cash-out', cashout: 80 });
  keys.push({ key: `bet:${co.id}`, open: false });
  expect(keys).toHaveLength(13);
  // BT-196: the dutch and the rollover first, then the rest, inside each the Bets page's order
  const tall = (k: string) => !k.startsWith('bet:');

  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');

  for (const size of [
    { width: 1366, height: 768 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(size);
    await page.goto('/analytics?tab=calendar&month=2000-02');
    await page.locator('[data-testid=cal-day][data-date="2000-02-16"]').click();
    const panel = page.getByTestId('day-panel');
    const scroll = page.getByTestId('panel-scroll');
    await expect(panel.getByTestId('panel-card')).toHaveCount(13);
    // as tall as the window, no sideways scroll, 3 columns at both sizes
    const box = (await panel.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(size.height - 1);
    expect(await panel.getAttribute('data-columns')).toBe('3');
    expect(await scroll.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await panel.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    // no card cut by the panel's edge, every card fully inside the scroll area's width
    const edge = await scroll.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, right: r.left + e.clientWidth };
    });
    const cards = await panel.getByTestId('panel-card').evaluateAll((els) => els.map((e) => ({ key: e.getAttribute('data-key'), ...e.getBoundingClientRect().toJSON() })));
    for (const c of cards) {
      expect(c.left).toBeGreaterThanOrEqual(edge.left);
      expect(c.right).toBeLessThanOrEqual(edge.right + 0.5);
    }
    // tall cards first, in rows of three read left to right, a row's cards as high as each other
    expect(cards.map((c) => tall(c.key!))).toEqual(cards.map((_, i) => i < 2));
    expect(cards.map((c) => c.key).sort()).toEqual(keys.map((k) => k.key).sort());
    for (let i = 0; i < cards.length; i++) {
      const start = cards[i - (i % 3)]!;
      expect(cards[i]!.top).toBeCloseTo(start.top, 0);
      expect(cards[i]!.height).toBeCloseTo(start.height, 0);
      expect(cards[i]!.left - start.left).toBeCloseTo((i % 3) * 312, 0);
    }
    // each settled card shows a net, an open one none
    for (const k of keys) await expect(panel.locator(`[data-key="${k.key}"]`).getByTestId('card-net')).toHaveCount(k.open ? 0 : 1);
    await expect(panel.locator(`[data-key="bet:${co.id}"]`).getByTestId('card-net')).toHaveText('-R$ 20,00');
    // the header stays in view after scrolling to the last card
    await panel.getByTestId('panel-card').last().scrollIntoViewIfNeeded();
    await expect(panel.getByTestId('panel-card').last()).toBeInViewport();
    await expect(page.getByTestId('panel-net')).toBeInViewport();
    await expect(page.getByTestId('panel-open-bets')).toBeInViewport();
    // a click outside closes it
    await page.getByTestId('cal-title').click();
    await expect(panel).toHaveCount(0);
  }
});
