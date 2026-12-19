// BT-131: every Major on the same number of PPs. A game with more legs than PPs can hold is named and Generate waits;
// taking a leg out makes it even. Numbers that do not divide are refused with the nearest that work for the shots too.
import { expect, test } from './helpers';

type Saved = { id: string; legs: { id: string; tier: string; game: string }[]; tickets: { legIds: string[] }[] };

test('BT-131: a game too full waits, a leg out makes every Major even, uneven numbers get suggestions', async ({ page, request, tag }) => {
  // 20 PPs × 2 over 5 Majors: 8 each; 20 × 1 over 10 shots: 2 each. Kings: 8 + 8 + 2 + 2 + the combo's 2 = 22
  const kings = 'Kings @ Pelicans';
  const part = (selection: string, game: string) => ({ sport: '', date: '', game, market: '', selection, odds: 1.7 });
  const legs = [
    { id: 'mm', selection: `${tag} MM`, odds: 2, tier: 'mm', game: 'G0' },
    ...[1.8, 1.9, 2, 2.1, 2.2].map((odds, i) => ({ id: `m${i}`, selection: `${tag} M${i}`, odds, tier: 'major', game: i < 2 ? kings : `G${i}` })),
    ...Array.from({ length: 9 }, (_, i) => ({ id: `s${i}`, selection: `${tag} S${i}`, odds: 2.5 + (i % 3) * 0.2, tier: 'shot', game: i < 2 ? kings : `H${i}` })),
    { id: 'c', selection: `${tag} C`, odds: 2.9, tier: 'shot', game: `${kings} / H9`, parts: [part('c1', kings), part('c2', 'H9')] },
  ];
  const res = await request.post('/api/pp', { data: { name: `${tag} even`, placedDate: '2000-01-01', book: tag, stake: 0.5, money: 'hypothetical', legs, tickets: [] } });
  expect(res.status()).toBe(201);
  const b = (await res.json()) as { id: string };
  const fetchBatch = async () => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.id === b.id)!;

  await page.goto(`/pp/${b.id}?edit=1`);
  await page.getByRole('tab', { name: 'Build' }).click();
  const builder = page.getByTestId('builder');
  const generate = builder.getByRole('button', { name: /^Generate \d+ PPs$/ });
  await builder.getByLabel('Number of PPs').fill('20');
  await builder.getByLabel('Minimum odds').fill('8');
  await builder.getByLabel('Major: per PP').fill('2');
  await builder.getByLabel('PP shots per PP').fill('1');
  await expect(builder.getByTestId('game-full')).toContainText(`${kings} needs 22 of 20 PPs: ${tag} M0 8, ${tag} M1 8, ${tag} S0 2, ${tag} S1 2, ${tag} C 2. Take one out or use another game.`);
  await expect(generate).toBeDisabled();

  // the Legs tab says it too; the combo goes out, and with a shot from another game in its place it is 20 of 20
  await page.getByRole('tab', { name: /Legs/ }).click();
  const planner = page.getByTestId('shot-planner');
  await expect(planner.getByTestId('plan-game-full')).toContainText(`${kings} needs 22 of 20 PPs`);
  await expect(planner.getByTestId('major-plan')).toHaveText('5 Majors: each on 8 PPs');
  page.on('dialog', (d) => void d.accept());
  await page.getByTestId('pp-leg').filter({ hasText: `${tag} C` }).getByRole('button', { name: 'Remove leg' }).click();
  await expect.poll(async () => (await fetchBatch()).legs.length).toBe(15);
  const f = page.getByRole('form', { name: 'Add leg' });
  await f.getByLabel('Leg tier').selectOption({ label: 'PP shot' });
  await f.getByLabel('Leg game').fill('H9');
  await f.getByLabel('Leg selection').fill(`${tag} S9`);
  await f.getByLabel('Leg odds').fill('2.9');
  await f.getByRole('button', { name: 'Add leg' }).click();
  await expect(planner.getByTestId('plan-game-full')).toHaveCount(0);

  // 13 PPs do not split 5 Majors: the nearest numbers that split the 10 shots too are 10 and 20 (not 15)
  await planner.getByLabel('Number of PPs').fill('13');
  await expect(planner.getByTestId('major-plan')).toContainText('5 Majors do not split evenly over 13 PPs × 2 (26 ÷ 5 = 5.20)');
  await page.getByRole('tab', { name: 'Build' }).click();
  const uneven = builder.getByTestId('majors-not-even');
  await expect(uneven).toContainText('Every Major must be on the same number of PPs.');
  await expect(uneven.getByRole('button', { name: /^\d+ PPs/ })).toHaveText(['10 PPs (4 each)', '20 PPs (8 each)']);
  await expect(generate).toBeDisabled();
  await uneven.getByRole('button', { name: '20 PPs (8 each)' }).click();
  await expect(builder.getByLabel('Number of PPs')).toHaveValue('20');
  await expect(uneven).toHaveCount(0);

  await generate.click();
  await expect.poll(async () => (await fetchBatch()).tickets.length).toBe(20);
  const saved = await fetchBatch();
  for (const l of saved.legs.filter((x) => x.tier !== 'mm')) expect(saved.tickets.filter((t) => t.legIds.includes(l.id))).toHaveLength(l.tier === 'major' ? 8 : 2);
  const inKings = new Set(saved.legs.filter((l) => l.game === kings).map((l) => l.id));
  for (const t of saved.tickets) expect(t.legIds.filter((id) => inKings.has(id))).toHaveLength(1); // 20 of 20 places
});
