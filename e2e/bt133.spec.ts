// BT-133: a new batch has a size: Micro is the book's lowest bet, Small / Medium / Big an average stake, Custom a typed
// minimum. Also BT-132's line when a ceiling brings soft stakes down, which no batch could reach before sizes.
import type { Page } from '@playwright/test';
import { expect, saved as allSaved, test } from './helpers';

type Saved = { id: string; name: string; stake: number; size?: string; lowest?: number; ceiling?: number | null; tickets: { number: number; stake: number }[] };

const legsOf = (tag: string) => [
  { id: 'mm', selection: `${tag} MM`, odds: 2, tier: 'mm', game: 'G0' },
  ...[1.7, 1.8, 1.9, 2, 2.1].map((odds, i) => ({ id: `m${i}`, selection: `${tag} M${i}`, odds, tier: 'major', game: `G${i + 1}` })),
  ...[4, 4.2, 4.4, 4.6, 4.8, 5, 5.2, 5.4, 5.6, 7].map((odds, i) => ({ id: `s${i}`, selection: `${tag} S${i}`, odds, tier: 'shot', game: `H${i}` })),
];
const total = (b: Saved) => b.tickets.reduce((a, t) => a + Math.round(t.stake * 100), 0);

async function openForm(page: Page) {
  await page.goto('/pp');
  await page.getByRole('button', { name: 'New batch' }).click();
  return page.getByRole('form', { name: 'New batch' });
}

// back to what most books take: nothing is kept for the test's book, passed or failed
test.afterEach(async ({ request, tag }) => {
  const back = await request.put('/api/lowest-bets', { data: { book: `${tag} Book`, amount: 0.5 } });
  expect(Object.keys((await back.json()) as object).filter((k) => k.includes(tag))).toEqual([]);
});

test('BT-133: Micro and its label, a book’s own lowest bet, Custom with the typed amount', async ({ page, request, tag }) => {
  const named = async (name: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.name === name);
  const create = async (form: Awaited<ReturnType<typeof openForm>>, name: string) => {
    await form.getByLabel('Batch name').fill(name);
    await form.getByLabel('Placed date').fill('01/01/2000');
    await form.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(/\/pp\/[^/?]+\?tab=board/);
    return (await named(name))!;
  };
  const low = () => page.getByTestId('lowest-bet');

  // Micro at any book: 0,50
  let nb = await openForm(page);
  await nb.getByLabel('Size').selectOption('Micro');
  await nb.getByLabel('Book', { exact: true }).fill('');
  await expect(low()).toHaveText('Micro: 0,50, the lowest most books take');
  await nb.getByLabel('Book', { exact: true }).fill(`${tag} Book`);
  await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('0,50');
  const micro = await create(nb, `${tag} micro`);
  expect(micro).toMatchObject({ stake: 0.5, size: 'micro', lowest: 0.5 });
  await expect(page.getByTestId('batch-size')).toHaveText('Micro');
  await expect(page.getByTestId('stake-per-pp')).toHaveText(/^min .*0,50 per PP$/);

  // the book takes 1,00 at the least: Micro follows, and it is remembered however the name is typed
  nb = await openForm(page);
  await nb.getByLabel('Size').selectOption('Micro');
  await nb.getByLabel('Book', { exact: true }).fill(`${tag} Book`);
  await nb.getByLabel(`Lowest bet at ${tag} Book`).fill('1');
  await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('1,00');
  await expect(low()).toContainText(`Micro: 1,00, the lowest ${tag} Book takes`);
  const own = await create(nb, `${tag} own`);
  expect(own).toMatchObject({ stake: 1, size: 'micro', lowest: 1 });
  nb = await openForm(page);
  await nb.getByLabel('Size').selectOption('Micro');
  await nb.getByLabel('Book', { exact: true }).fill(`${tag.toUpperCase()}book`);
  await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('1,00');
  await nb.getByLabel('Book', { exact: true }).fill(`${tag} other`);
  await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('0,50');

  // a size puts its amount; an amount typed over it makes it Custom, with no label
  await nb.getByLabel('Size').selectOption('Small');
  await expect(nb.getByLabel('Average stake per PP')).toHaveValue('1,00');
  await expect(low()).toHaveCount(0);
  await nb.getByLabel('Average stake per PP').fill('1,30');
  await expect(nb.getByLabel('Size')).toHaveValue('custom');
  await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('1,30');
  await nb.getByLabel('Size').selectOption('Big');
  await expect(nb.getByLabel('Average stake per PP')).toHaveValue('5,00');
  await nb.getByLabel('Average stake per PP').fill('1,30');
  const custom = await create(nb, `${tag} custom`);
  expect(custom).toMatchObject({ stake: 1.3, size: 'custom' });

  // Edit: the size changes there too, and the amount with it
  await page.getByTestId('edit-toggle').click();
  const fields = page.getByTestId('batch-fields');
  await fields.getByLabel('Size').selectOption('Medium');
  await expect(fields.getByLabel('Average stake per PP')).toHaveValue('2');
  await fields.getByLabel('Average stake per PP').fill('1,4');
  await fields.getByLabel('Average stake per PP').press('Enter');
  await expect(fields.getByLabel('Size')).toHaveValue('custom');
  await allSaved(page);
  expect(await named(`${tag} custom`)).toMatchObject({ stake: 1.4, size: 'custom' });
  await page.getByTestId('edit-toggle').click();
  await expect(page.getByTestId('stake-per-pp')).toHaveText(/^min .*1,40 per PP$/);
  await expect(page.getByTestId('batch-size')).toHaveCount(0);

  // the PP list
  await page.goto('/pp');
  const row = (id: string) => page.locator(`[data-testid="batch-row"][data-batch-id="${id}"]`);
  await expect(row(micro.id).getByTestId('batch-size')).toHaveText('Micro');
  await expect(row(micro.id).getByTestId('stake-per-pp')).toHaveText(/^min .*0,50 per PP$/); // made before the book's lowest bet changed
  await expect(row(own.id).getByTestId('stake-per-pp')).toHaveText(/^min .*1,00 per PP$/);
  await expect(row(custom.id).getByTestId('batch-size')).toHaveCount(0);

});

test('BT-133: the form starts with the last batch’s size, and each size has its own ceiling', async ({ page, request, tag }) => {
  // newer than any other batch: days that have not come
  for (const [placedDate, data] of [
    ['2098-01-01', { stake: 0.5, size: 'micro', ceiling: 10 }],
    ['2099-01-01', { stake: 5, size: 'big', ceiling: 80 }],
  ] as const)
    expect((await request.post('/api/pp', { data: { name: `${tag} ${data.size}`, placedDate, book: tag, money: 'hypothetical', legs: [], tickets: [], ...data } })).status()).toBe(201);
  const nb = await openForm(page);
  const amount = nb.getByLabel('Cost ceiling', { exact: true });
  await expect(nb.getByLabel('Size')).toHaveValue('big');
  await expect(nb.getByLabel('Average stake per PP')).toHaveValue('5,00');
  await expect(amount).toHaveValue('80,00');
  await nb.getByLabel('Size').selectOption('Micro');
  await expect(amount).toHaveValue('10,00');
  // typed over the size's amount: the ceiling set here stays
  await amount.fill('12');
  await nb.getByLabel('Minimum stake per PP').fill('0,60');
  await expect(nb.getByLabel('Size')).toHaveValue('custom');
  await expect(amount).toHaveValue('12');
  await nb.getByLabel('Size').selectOption('Big');
  await expect(amount).toHaveValue('80,00');
});

test('BT-133: Small costs PPs × 1.00; a ceiling brings the average down, and Custom’s minimum', async ({ page, request, tag }) => {
  const make = async (over: Record<string, unknown>) => {
    const res = await request.post('/api/pp', { data: { name: `${tag} ${String(over.size)}`, placedDate: '2000-01-01', book: tag, money: 'hypothetical', legs: legsOf(tag), tickets: [], ...over } });
    expect(res.status()).toBe(201);
    return (await res.json()) as Saved;
  };
  const fetchBatch = async (id: string) => ((await (await request.get('/api/pp')).json()) as Saved[]).find((x) => x.id === id)!;
  const builder = page.getByTestId('builder');
  const generate = builder.getByRole('button', { name: /^Generate \d+ PPs$/ });
  const open = async (id: string) => {
    await page.goto(`/pp/${id}?tab=build`);
    await builder.getByLabel('Number of PPs').fill('20');
    await builder.getByLabel('Minimum odds').fill('8');
    await builder.getByLabel('Up to (flexible)').fill('60');
    await builder.getByLabel('PP shots per PP').fill('1');
    await expect(generate).toBeEnabled();
  };
  page.on('dialog', (d) => void d.accept());

  const small = await make({ size: 'small', stake: 1, lowest: 0.5 });
  await open(small.id);
  await expect(page.getByTestId('batch-size')).toHaveText('Small');
  await expect(page.getByTestId('stake-per-pp')).toHaveText(/^avg .*1,00 per PP$/);
  await expect(builder.getByTestId('pv-size')).toHaveText(/1,00 \(Small\)$/);
  await expect(builder.getByTestId('stakes-lowered')).toHaveCount(0);
  await generate.click();
  await expect.poll(async () => (await fetchBatch(small.id)).tickets.length).toBe(20);
  expect(Math.abs(total(await fetchBatch(small.id)) - 2000)).toBeLessThanOrEqual(10);

  // over the ceiling: lowered on average, Generate stays open, the batch is still Small
  await builder.getByLabel('Set a cost ceiling?').check();
  await builder.getByLabel('Cost ceiling', { exact: true }).fill('18');
  await expect(builder.getByTestId('stakes-lowered')).toHaveText(/^Stakes lowered to fit your ceiling: H\$\s0,90 on average instead of H\$\s1,00\.$/);
  await expect(builder.getByTestId('over-ceiling')).toHaveCount(0);
  await generate.click();
  await expect.poll(async () => total(await fetchBatch(small.id))).toBeLessThanOrEqual(1800);
  expect(total(await fetchBatch(small.id))).toBeGreaterThan(1780);
  expect(await fetchBatch(small.id)).toMatchObject({ size: 'small', stake: 1, ceiling: 18 });
  // under the book's lowest bet on every PP: it waits
  await builder.getByLabel('Cost ceiling', { exact: true }).fill('9');
  await expect(generate).toBeDisabled();
  await expect(builder.getByTestId('over-ceiling')).toContainText(/at H\$\s0,50 each, it pays for 18 PPs at the very most/);

  // Custom: the minimum comes down
  const custom = await make({ size: 'custom', stake: 1, lowest: 0.5, ceiling: 22 });
  await open(custom.id);
  await expect(builder.getByTestId('pv-size')).toHaveText(/1,00 \(Custom\)$/);
  await expect(builder.getByTestId('stakes-lowered')).toHaveText(/^Stakes lowered to fit your ceiling: from H\$\s0,\d\d instead of H\$\s1,00\.$/);
  await generate.click();
  await expect.poll(async () => (await fetchBatch(custom.id)).tickets.length).toBe(20);
  expect(total(await fetchBatch(custom.id))).toBeLessThanOrEqual(2200);

  // a book whose lowest bet is over the size's amount: the average goes up and Build says by how much
  const dear = await make({ size: 'small', stake: 1, lowest: 2 });
  await open(dear.id);
  await expect(builder.getByTestId('pv-raised')).toContainText(/on average here, H\$\s\d,\d\d over: no PP goes under H\$\s2,00, the book's lowest bet/);
});
