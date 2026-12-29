// BT-195: the wins banked on a day of the Analytics Calendar: their odds beside its record, for good, and the list behind them.
import { createBet, expect, panelAsCards, test, viewMenu } from './helpers';

test('a calendar day shows what is banked, apart from its net and its pending bets', async ({ page, request, tag }) => {
  const day = { placedDate: '2000-01-08', gameDate: '2000-01-08' };
  await createBet(request, { ...day, betText: `${tag} lost`, stake: 40, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} pending`, stake: 10 });
  await createBet(request, { ...day, betText: `${tag} shot one`, stake: 100, odds: 1.5, result: 'won', rolloverId: `${tag}-one`, banked: true });
  await createBet(request, { ...day, betText: `${tag} shot two`, stake: 100, odds: 1.9, result: 'won', rolloverId: `${tag}-two`, banked: true });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');

  const cell = page.locator('[data-testid=cal-day][data-date="2000-01-08"]');
  await expect(cell.getByTestId('cal-net')).toHaveText('-R$ 40,00');
  await expect(cell.getByTestId('cal-banked')).toHaveText('2 banked · 1.50 1.90');
  await expect(page.getByTestId('cal-banked')).toHaveCount(1);
  await expect(page.locator('[data-testid=cal-week][data-week="2000-01-03"]').getByTestId('cal-week-banked')).toHaveText('2 banked · avg 1.70 · 1.50 to 1.90');
  await expect(page.getByTestId('cal-month-banked')).toHaveText('2 banked · avg 1.70 · 1.50 to 1.90');
  // it fits in the cell, above the buttons
  const line = (await cell.getByTestId('cal-banked').boundingBox())!;
  const buttons = (await page.locator('[data-testid=cal-cell][data-date="2000-01-08"]').getByTestId('cal-buttons').boundingBox())!;
  expect(line.y + line.height).toBeLessThanOrEqual(buttons.y + 1);
  expect(await cell.getByTestId('cal-banked').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);

  await cell.getByTestId('cal-net').hover();
  const tip = page.getByTestId('cal-tip').filter({ visible: true });
  await expect(tip).toContainText('4 (1 pending)');
  // pointing at the line itself: the list, in place of the tip
  await cell.getByTestId('cal-banked').hover();
  const list = page.getByTestId('cal-banked-list');
  await expect(list.getByTestId('banked-win')).toHaveText([/shot one.*1\.50still riding$/i, /shot two.*1\.90still riding$/i]);
  await expect(list.getByTestId('banked-waiting')).toHaveText(/R\$\s340,00$/);
  await expect(tip).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('calendar-banked.png') });

  await cell.getByTestId('cal-net').click();
  await expect(page.getByTestId('panel-count')).toHaveText('4 bets · 1 pending');
  await expect(page.getByTestId('panel-banked')).toHaveText('2 banked · 1.50 1.90 · avg 1.70');
  await page.keyboard.press('Escape');

  // the next bet of the first shot, on a later day, and lost: the first day still says both
  await createBet(request, { betText: `${tag} next`, stake: 150, odds: 1.3, result: 'lost', rolloverId: `${tag}-one`, placedDate: '2000-01-09', gameDate: '2000-01-09' });
  await page.reload();
  await expect(cell.getByTestId('cal-banked')).toHaveText('2 banked · 1.50 1.90');
  await expect(cell.getByTestId('cal-record')).toHaveText('0W-1L');
  await expect(page.locator('[data-testid=cal-day][data-date="2000-01-09"]').getByTestId('cal-banked')).toHaveCount(0);
  await cell.getByTestId('cal-banked').hover();
  await expect(list.getByTestId('banked-win').first()).toHaveText(/1\.50lost later$/);
  await expect(list.getByTestId('banked-waiting')).toHaveText(/R\$\s190,00$/);
});

test('BT-195: seven banked wins fit a day of a six-week month on a small laptop', async ({ page, request, tag }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const day = { placedDate: '2000-01-03', gameDate: '2000-01-03', money: 'real' };
  await createBet(request, { ...day, betText: `${tag} lost`, stake: 1000, result: 'lost' });
  for (const [i, odds] of [1.3, 1.4, 1.5, 1.6, 1.65, 1.7, 1.72].entries()) await createBet(request, { ...day, betText: `${tag} a win with a rather long name ${i}`, stake: 100, odds, result: 'won', rolloverId: `${tag}-${i}`, banked: true });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  const cell = page.locator('[data-testid=cal-cell][data-date="2000-01-03"]');
  const line = cell.getByTestId('cal-banked');
  await expect(line).toHaveText('7 banked · avg 1.55 · 1.30 to 1.72');
  const box = async (l: typeof line) => (await l.boundingBox())!;
  const [c, l, n, b] = [await box(cell), await box(line), await box(cell.getByTestId('cal-net')), await box(cell.getByTestId('cal-buttons'))];
  await page.screenshot({ path: test.info().outputPath('seven.png') });
  expect(n.y).toBeGreaterThanOrEqual(c.y);
  // the box of a line of text reaches a little under its letters
  expect(l.y + l.height).toBeLessThanOrEqual(b.y + 3);
  expect(l.x).toBeGreaterThanOrEqual(c.x);
  expect(l.x + l.width).toBeLessThanOrEqual(c.x + c.width);
  // the week beside it holds its lines too
  const week = page.locator('[data-testid=cal-week][data-week="2000-01-03"]');
  const held = async (when: string) => {
    const s = await week.evaluate((e) => ({ width: e.scrollWidth, roomWide: e.clientWidth, height: e.scrollHeight, roomHigh: e.clientHeight }));
    expect(s.width, `${when}: width`).toBeLessThanOrEqual(s.roomWide);
    expect(s.height, `${when}: height`).toBeLessThanOrEqual(s.roomHigh);
  };
  await held('as drawn');
  // Linux and Windows draw the same font a little differently: up to half a pixel more a letter, or a pixel more a line, still fits
  await week.evaluate((e) => (e.style.letterSpacing = '0.5px'));
  await held('wider letters');
  await week.evaluate((e) => (e.style.letterSpacing = ''));
  const lines = await week.evaluate((e) => [...e.children].reduce((sum, k) => sum + k.getBoundingClientRect().height, 0));
  expect(lines + 4, 'room to spare for four lines').toBeLessThanOrEqual(await week.evaluate((e) => e.clientHeight));
  // the whole list is inside the window
  await line.hover();
  const list = page.getByTestId('cal-banked-list');
  await expect(list.getByTestId('banked-win')).toHaveCount(7);
  const r = await box(list);
  await page.screenshot({ path: test.info().outputPath('seven-list.png') });
  expect(r.x).toBeGreaterThanOrEqual(0);
  expect(r.y).toBeGreaterThanOrEqual(0);
  expect(r.y + r.height).toBeLessThanOrEqual(768);
});

test('each card of the day panel says what it made, lost or has banked', async ({ page, request, tag }) => {
  await panelAsCards(page);
  const day = { placedDate: '2000-01-08', gameDate: '2000-01-08', stake: 100 };
  await createBet(request, { ...day, betText: `${tag} open shot`, odds: 1.75, result: 'won', rolloverId: `${tag}-one`, banked: true });
  await createBet(request, { ...day, betText: `${tag} lost`, result: 'lost' });
  await createBet(request, { ...day, betText: `${tag} split a`, dutchId: `${tag}-d`, odds: 3.5, result: 'won' });
  await createBet(request, { ...day, betText: `${tag} split b`, dutchId: `${tag}-d`, odds: 3.4, result: 'won', rolloverId: `${tag}-two`, banked: true });
  await page.goto('/analytics');
  await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
  await page.keyboard.press('Escape');
  await page.goto('/analytics?tab=calendar&month=2000-01');
  await page.locator('[data-testid=cal-day][data-date="2000-01-08"]').click();

  const card = (key: string) => page.locator(`[data-testid=panel-card][data-key="${key}"]`);
  const shot = card(`rollover:${tag}-one`);
  await expect(shot.getByTestId('card-banked')).toHaveText(/^R\$\s175,00 banked$/);
  await expect(shot.getByTestId('card-net')).toHaveCount(0);
  const dutch = card(`dutch:${tag}-d`);
  await expect(dutch.getByTestId('card-net')).toHaveText(/^\+R\$\s250,00$/);
  await expect(dutch.getByTestId('card-banked')).toHaveText(/^R\$\s340,00 banked$/);
  await expect(page.locator('[data-testid=panel-card][data-key^="bet:"]').getByTestId('card-net')).toHaveText(/^-R\$\s100,00$/);
  // the odds stay on one line (24px), and nothing runs out of the card
  for (const o of await page.getByTestId('card-odds').all()) expect((await o.boundingBox())!.height).toBeLessThan(30);
  for (const c of await page.getByTestId('bet-card').all()) expect(await c.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('cards.png') });
});
