// BT-129: the top of a batch shows each tier's hit rate, on every tab, and follows a settle at once.
import { expect, test } from './helpers';

test('BT-129: legs won per tier at the top of a batch, on every tab, updated by settling', async ({ page, request, tag }) => {
  const leg = (id: string, tier: string, result: string) => ({ id, selection: `${tag} ${id}`, tier, odds: 2, result });
  const legs = [
    ...['A', 'B', 'C'].map((id) => leg(id, 'major', 'won')),
    leg('D', 'major', 'lost'),
    leg('E', 'major', 'void'),
    leg('F', 'major', 'pending'),
    leg('G', 'shot', 'pending'),
  ];
  const tickets = [
    { id: 't1', number: 1, legIds: ['A', 'F', 'G'] },
    { id: 't2', number: 2, legIds: ['A', 'B', 'G'] },
  ];
  const res = await request.post('/api/pp', { data: { name: `${tag} hits`, placedDate: '2000-01-01', book: tag, stake: 2, money: 'real', legs, tickets } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/pp/${id}`);
  const hits = page.getByTestId('tier-hit');
  for (const name of [/Tickets/, /Build/, /Stats/, /Legs/]) {
    await page.getByRole('tab', { name }).click();
    await expect(hits).toHaveText(['Major 3/4 75% · 1 left', 'PP shot - · 1 left']);
  }

  // settle the pending Major as won: 4/5 at once
  await page.getByTestId('pp-leg').filter({ hasText: `${tag} F` }).getByRole('button', { name: /Won/ }).click();
  await expect(hits).toHaveText(['Major 4/5 80%', 'PP shot - · 1 left']);
  await page.keyboard.press('z');
  await expect(hits).toHaveText(['Major 3/4 75% · 1 left', 'PP shot - · 1 left']);
});
