// BT-147: a ladder for the gauntlet whiteboard: listed, read by its id, and drawn by the betkit on a page that is not
// bettracker, in even rows with nothing cut.
import { createBet, expect, test } from './helpers';
import { HOST, hostPage } from './kitHost';

// BT-202: the finished ones are in the same answer, apart
test('BT-202: a finished ladder is found by its pick, and is not among the open ones', async ({ request, tag }) => {
  await createBet(request, { rolloverId: `${tag}-o`, ladder: { goalRungs: null, goalAmount: null, taken: false }, betText: `${tag} dead`, result: 'lost' });
  const list = (await (await request.get(`/api/ladders?q=${tag}`)).json()) as { ladders: unknown[]; finished: { id: string; day: string; pill: { label: string } }[] };
  expect(list.ladders).toEqual([]);
  expect(list.finished.map((l) => [l.id, l.day, l.pill.label])).toEqual([[`${tag}-o`, '2000-01-01', 'Lost']]);
});

test('BT-147: the open ladders are listed, one is drawn with its rungs, skipped and planned rows, and a deleted one says so', async ({ page, request, tag, browser, baseURL }) => {
  const id = `${tag}-l`;
  const skip = `${tag}-s`;
  const long = `${tag} ${'a long pick that keeps going '.repeat(6)}end`;
  const ladder = { goalRungs: null, goalAmount: 20000, taken: false, planned: [{ id: 'p1', selection: `${tag} later`, odds: 1.5, date: '' }] };
  const base = { rolloverId: id, ladder, money: 'hypothetical', placedDate: '2000-01-05', gameDate: '2000-01-05' };
  const first = await createBet(request, { ...base, betText: `${tag} one`, stake: 2800, odds: 1.9, result: 'won', situation: 'live', legs: [{ sport: 'Basketball', game: 'Suns vs Grizzlies', selection: `${tag} one` }] });
  await createBet(request, {
    ...base,
    type: 'combination',
    betText: `${tag} combo`,
    stake: 5320,
    odds: 2.03,
    legs: [
      { sport: 'Basketball', game: 'Celtics vs Knicks', selection: `${tag} leg one`, odds: 1.4, result: 'won' },
      { sport: 'Basketball', game: 'Heat vs Magic', selection: long, odds: 1.45 },
    ],
  });
  try {
    const { id: _id, createdAt: _c, updatedAt: _u, ...asPlaced } = first;
    void [_id, _c, _u];
    const res = await request.put('/api/skipped-bets', { data: { id: skip, why: 'Odds melted', ladder: id, after: first.id, result: 'pending', bet: { ...asPlaced, betText: `${tag} skipped`, rolloverId: null, ladder: null, result: 'pending' }, createdAt: new Date().toISOString() } });
    expect(res.ok(), await res.text()).toBe(true);

    const list = (await (await request.get('/api/ladders')).json()) as { ladders: { id: string; line: string }[] };
    expect(list.ladders.find((l) => l.id === id)?.line.replace(/\u00a0/g, ' ')).toBe('Win → H$ 10.799,60 · Lose → dead');

    await hostPage(page, `const a = await (await fetch(kit.ladderUrl(new URLSearchParams(location.search).get('id')))).json();
      show(jsxRuntime.jsx(kit.LadderCard, { ladder: a }));`);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${HOST}?id=${encodeURIComponent(id)}`);
    const card = page.getByTestId('ladder-card');
    await expect(card).toBeVisible();
    if (process.env.SHOT) await card.screenshot({ path: `${process.env.SHOT}-ladder-card.png` });
    await expect(card.getByTestId('goal-bar')).toContainText('H$ 5.320,00 of H$ 20.000,00 · 26%');
    await expect(card.getByTestId('ladder-next')).toHaveText('Win → H$ 10.799,60 · Lose → dead');
    await expect(card.getByTestId('ladder-name')).toHaveAttribute('href', `/bets?sel=${encodeURIComponent(`rollover:${id}`)}`);
    await expect(card.locator('button, input')).toHaveCount(0);

    const rows = await card.getByTestId('ladder-row').evaluateAll((els) =>
      els.map((el) => {
        const cells = [...el.querySelectorAll<HTMLElement>('[data-col]')];
        return {
          kind: el.getAttribute('data-kind'),
          text: el.textContent!,
          height: Math.round(el.getBoundingClientRect().height * 100) / 100,
          cols: cells.filter((c) => c.dataset.col !== 'bet').map((c) => [c.dataset.col, Math.round(c.getBoundingClientRect().left), Math.round(c.getBoundingClientRect().right)].join(' ')).join(),
          spills: cells.some((c) => [...c.querySelectorAll('*')].some((e) => e.getBoundingClientRect().right > c.getBoundingClientRect().right + 0.5)),
          faded: Number(getComputedStyle(el).opacity) < 1,
        };
      }),
    );
    expect(rows.map((r) => [r.kind, r.faded])).toEqual([['rung', false], ['leg', false], ['skipped', true], ['rung', false], ['leg', false], ['leg', false], ['planned', true]]);
    expect(rows[2]!.text).toContain('Skipped: Odds melted');
    // one height, but for the long pick, which wraps
    expect(rows.filter((r) => r.height !== 44).map((r) => r.text.includes('keeps going'))).toEqual([true]);
    expect(new Set(rows.map((r) => r.cols)).size).toBe(1);
    expect(rows.filter((r) => r.spills).map((r) => r.text)).toEqual([]);
    expect(errors).toEqual([]);

    // behind the password, as every bet
    const out = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    expect((await out.request.get(`${baseURL}/bets/api/ladders`)).status()).toBe(401);
    await out.close();
  } finally {
    await request.delete('/api/skipped-bets', { data: { id: skip } });
  }
  const gone = await request.get(`/api/ladders?id=${tag}-none`);
  expect([gone.status(), ((await gone.json()) as { error: string }).error]).toEqual([404, 'This ladder is not in bettracker any more']);
});
