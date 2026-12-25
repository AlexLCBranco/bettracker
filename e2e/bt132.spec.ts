// BT-132: an optional ceiling on what a PP batch costs. Over it Generate waits and the suggested number of PPs really
// fits; turned off, Build generates as without one; a stake raised afterwards only gets a note.
import { expect, test } from './helpers';

type Saved = { id: string; name: string; ceiling?: number | null; tickets: { number: number; stake: number }[] };

const legsOf = (tag: string) => [
  { id: 'mm', selection: `${tag} MM`, odds: 2, tier: 'mm', game: 'G0' },
  ...[1.7, 1.8, 1.9, 2, 2.1].map((odds, i) => ({ id: `m${i}`, selection: `${tag} M${i}`, odds, tier: 'major', game: `G${i + 1}` })),
  ...[4, 4.2, 4.4, 4.6, 4.8, 5, 5.2, 5.4, 5.6, 7].map((odds, i) => ({ id: `s${i}`, selection: `${tag} S${i}`, odds, tier: 'shot', game: `H${i}` })),
];

test('BT-132: over the ceiling Generate waits, the suggested PPs fit; turned off, it generates as today', async ({ page, request, tag }) => {
  const res = await request.post('/api/pp', { data: { name: `${tag} ceiling`, placedDate: '2000-01-01', book: tag, stake: 0.5, money: 'hypothetical', legs: legsOf(tag), tickets: [] } });
  expect(res.status()).toBe(201);
  const b = (await res.json()) as { id: string };
  const fetchBatch = async () => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.id === b.id)!;
  expect((await fetchBatch()).ceiling ?? null).toBeNull();

  await page.goto(`/pp/${b.id}?tab=build`);
  const builder = page.getByTestId('builder');
  const generate = builder.getByRole('button', { name: /^Generate \d+ PPs$/ });
  await builder.getByLabel('Number of PPs').fill('20');
  await builder.getByLabel('Minimum odds').fill('8');
  await builder.getByLabel('Up to (flexible)').fill('60');
  await builder.getByLabel('PP shots per PP').fill('1');
  await expect(generate).toBeEnabled();
  await expect(builder.getByTestId('pv-stake')).not.toContainText('ceiling');

  // on, with no amount yet: it waits for one; then it counts as it is typed
  const toggle = builder.getByLabel('Set a cost ceiling?');
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(builder.getByTestId('ceiling-missing')).toBeVisible();
  await expect(generate).toBeDisabled();
  await builder.getByLabel('Cost ceiling', { exact: true }).fill('10');
  await expect(builder.getByTestId('pv-stake')).toContainText('over your ceiling');
  const over = builder.getByTestId('over-ceiling');
  await expect(over).toContainText('over your ceiling of H$ 10,00');
  await expect(over.getByTestId('longest-pp')).toContainText(`raises every other stake: ${tag} S9 at 7.00 makes it long.`);
  await expect(generate).toBeDisabled();
  await builder.getByLabel('Cost ceiling', { exact: true }).press('Enter');
  await expect.poll(async () => (await fetchBatch()).ceiling).toBe(10);

  // under PPs × the minimum: no draw ever fits, said at once
  await builder.getByLabel('Cost ceiling', { exact: true }).fill('9,50');
  await expect(over).toContainText('Your ceiling of H$ 9,50 can never pay for 20 PPs: at H$ 0,50 each, it pays for 19 PPs at the very most.');
  await builder.getByLabel('Cost ceiling', { exact: true }).fill('10');

  // turned off: as without one; on again it has its amount back
  await toggle.uncheck();
  await expect(generate).toBeEnabled();
  await expect(over).toHaveCount(0);
  await expect.poll(async () => (await fetchBatch()).ceiling ?? null).toBeNull();
  await generate.click();
  await expect.poll(async () => (await fetchBatch()).tickets.length).toBe(20);
  expect((await fetchBatch()).tickets.reduce((a, t) => a + t.stake, 0)).toBeGreaterThan(10);
  await toggle.check();
  await expect(builder.getByLabel('Cost ceiling', { exact: true })).toHaveValue('10,00');
  await expect(page.getByTestId('over-ceiling-note')).toContainText('over your ceiling');

  // the suggested number of PPs fits, and generates
  page.on('dialog', (d) => void d.accept());
  const fewer = over.getByTestId('ceiling-fix').getByRole('button', { name: /^10 PPs/ });
  const cost = (await fewer.textContent())!.match(/H\$\s[\d,]+/)![0];
  await fewer.click();
  await expect(over).toHaveCount(0);
  await expect(builder.getByTestId('pv-stake')).toHaveText(`${cost} of H$ 10,00`);
  await generate.click();
  await expect.poll(async () => (await fetchBatch()).tickets.length).toBe(10);
  const saved = await fetchBatch();
  expect(saved.ceiling).toBe(10);
  expect(Math.round(saved.tickets.reduce((a, t) => a + t.stake, 0) * 100)).toBeLessThanOrEqual(1000);
  await expect(page.getByTestId('over-ceiling-note')).toHaveCount(0);

  // a stake typed higher in Place is kept; the top line says by how much the batch is over
  const total = saved.tickets.reduce((a, t) => a + t.stake, 0);
  const stake = builder.getByLabel('PP 1 stake');
  await stake.fill('9,00');
  await stake.press('Enter');
  const now = total - saved.tickets.find((t) => t.number === 1)!.stake + 9;
  const brl = (n: number) => `H$ ${n.toFixed(2).replace('.', ',')}`;
  await expect(page.getByTestId('over-ceiling-note')).toContainText(`all 10 PPs cost ${brl(now)}, ${brl(now - 10)} over your ceiling`);
  await expect.poll(async () => (await fetchBatch()).tickets.find((t) => t.number === 1)!.stake).toBe(9);
  await page.reload();
  await expect(page.getByTestId('over-ceiling-note')).toBeVisible();
});

test('BT-132: the New batch form sets a ceiling and starts with the last batch’s choice', async ({ page, request, tag }) => {
  const named = async (name: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.name === name);
  const open = async () => {
    await page.goto('/pp');
    await page.getByRole('button', { name: 'New batch' }).click();
    return page.getByRole('form', { name: 'New batch' });
  };
  // newer than any other batch: a day that has not come
  const last = await request.post('/api/pp', { data: { name: `${tag} last`, placedDate: '2099-01-01', book: tag, stake: 0.5, money: 'hypothetical', ceiling: 12.5, legs: [], tickets: [] } });
  expect(last.status()).toBe(201);
  let nb = await open();
  await expect(nb.getByLabel('Set a cost ceiling?')).toBeChecked();
  await expect(nb.getByLabel('Cost ceiling', { exact: true })).toHaveValue('12,50');
  await nb.getByLabel('Batch name').fill(`${tag} on`);
  await nb.getByLabel('Placed date').fill('01/01/2000');
  await nb.getByLabel('Cost ceiling', { exact: true }).fill('');
  await nb.getByRole('button', { name: 'Create' }).click();
  await expect(nb.getByRole('alert')).toHaveText('Type the cost ceiling, or turn it off');
  await nb.getByLabel('Cost ceiling', { exact: true }).fill('10');
  await nb.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
  expect((await named(`${tag} on`))!.ceiling).toBe(10);

  const off = await request.put(`/api/pp/${((await last.json()) as Saved).id}`, { data: { name: `${tag} last`, placedDate: '2099-01-01', book: tag, stake: 0.5, money: 'hypothetical', legs: [], tickets: [] } });
  expect(off.ok()).toBe(true);
  nb = await open();
  await expect(nb.getByLabel('Set a cost ceiling?')).not.toBeChecked();
  await nb.getByLabel('Batch name').fill(`${tag} off`);
  await nb.getByLabel('Placed date').fill('01/01/2000');
  await nb.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
  expect((await named(`${tag} off`))!.ceiling ?? null).toBeNull();
});
