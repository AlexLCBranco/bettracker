// Vercel requests are a budget: the books' lowest bets (BT-133) come with /api/units, so no page load asks for them on
// their own, and the New batch form has them from the start (never 0,50 while they are on their way).
import { expect, test } from './helpers';

test('the lowest bets cost no request of their own, and the PP page still has them', async ({ page, request, tag }) => {
  const book = `${tag} Book`;
  expect((await request.put('/api/lowest-bets', { data: { book, amount: 1.5 } })).ok()).toBe(true);
  try {
    const asked: string[] = [];
    page.on('request', (r) => asked.push(new URL(r.url()).pathname));
    const mine = () => asked.filter((x) => x.includes('lowest-bets'));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(asked.filter((x) => x.endsWith('/api/units'))).toHaveLength(1);
    expect(mine()).toEqual([]);

    await page.goto('/pp');
    await page.getByRole('button', { name: 'New batch' }).click();
    const nb = page.getByRole('form', { name: 'New batch' });
    await nb.getByLabel('Size').selectOption('Micro');
    await nb.getByLabel('Book', { exact: true }).fill(book);
    await expect(nb.getByLabel('Minimum stake per PP')).toHaveValue('1,50');
    expect(mine()).toEqual([]);
  } finally {
    await request.put('/api/lowest-bets', { data: { book, amount: 0.5 } });
  }
});
