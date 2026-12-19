// BT-128: a batch's Tickets tab can show each PP as a card, legs one per line; the filters and sorting are the rows'.
import { expect, test } from './helpers';

test('BT-128: Rows / Cards switch, one card per PP, same filters and sort, remembered', async ({ page, request, tag }) => {
  const leg = (id: string, tier: string, odds: number, over: Record<string, unknown> = {}) => ({ id, selection: `${tag} ${id}`, tier, odds, ...over });
  const legs = [
    leg('A', 'mm', 2, { result: 'won' }),
    leg('B', 'major', 2, { result: 'lost' }),
    leg('C', 'major', 1.5, { sport: 'Basketball', game: `${tag} X vs Y` }),
    leg('D', 'major', 3, { sport: 'Basketball', game: `${tag} X vs Y` }),
    leg('E', 'shot', 4),
    leg('F', 'shot', 5, { result: 'won' }),
    leg('G', 'shot', 6),
  ];
  const tickets = [
    { id: 't1', number: 1, legIds: ['A', 'B', 'E'] }, // dead
    { id: 't2', number: 2, legIds: ['A', 'F'], stake: 3, oddsOverride: 9.5 }, // won, the book's price
    { id: 't3', number: 3, legIds: ['A', 'C', 'D'] }, // two legs from one game
    { id: 't4', number: 4, legIds: ['A', 'E', 'G'] }, // E and G together twice: a repeated shot pair
    { id: 't5', number: 5, legIds: ['C', 'E', 'G'], placed: false },
  ];
  const res = await request.post('/api/pp', { data: { name: `${tag} cards`, placedDate: '2000-01-01', book: tag, stake: 2, money: 'real', legs, tickets } });
  expect(res.status(), await res.text()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/pp/${id}`);
  await page.getByRole('tab', { name: /Tickets/ }).click();
  const view = page.getByRole('group', { name: 'PP view' });
  const rows = page.getByTestId('ticket');
  const cards = page.getByTestId('ticket-card');
  const card = (n: number) => page.locator(`[data-testid="ticket-card"][data-number="${n}"]`);

  // rows are the default
  await expect(view.getByRole('button', { name: 'Rows' })).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(5);
  await expect(cards).toHaveCount(0);
  const rowBorder = await rows.first().getByTestId('ticket-leg').first().evaluate((e) => getComputedStyle(e).borderTopColor);

  await view.getByRole('button', { name: 'Cards' }).click();
  await expect(cards).toHaveCount(5);
  await expect(rows).toHaveCount(0);

  // PP 1: legs one per line, each with its odds and result
  const lines = card(1).getByTestId('ticket-leg');
  await expect(lines).toHaveText([`${tag} A2.00Won`, `${tag} B2.00Lost`, `${tag} E4.00Pending`]);
  const boxes = await lines.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, bottom: r.bottom })));
  expect(new Set(boxes.map((b) => b.x)).size).toBe(1);
  expect(boxes[1]!.y).toBeGreaterThanOrEqual(boxes[0]!.bottom);
  expect(boxes[2]!.y).toBeGreaterThanOrEqual(boxes[1]!.bottom);
  expect(await lines.first().evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(rowBorder);
  await expect(card(1).getByTestId('ticket-odds')).toHaveText('16.00estimated');
  await expect(card(1).getByTestId('ticket-stake')).toHaveText(/^R\$\s2,00$/);
  await expect(card(1).getByTestId('ticket-status')).toHaveText('Dead');
  await expect(card(1)).toContainText(/Profit.*2,00/);

  // PP 2: the book's price and the profit
  await expect(card(2).getByTestId('ticket-odds')).toHaveText('9.50book’s price');
  await expect(card(2).getByTestId('ticket-stake')).toHaveText(/^R\$\s3,00$/);
  await expect(card(2).getByTestId('ticket-potential')).toContainText('25,50');
  await expect(card(2).getByTestId('ticket-status')).toHaveText('Won');
  // PP 4: still open: what it would return (2 x 48)
  await expect(card(4)).toContainText(/Potential.*96,00/);

  // the warnings
  await expect(cards.filter({ has: page.getByTestId('ticket-same-game') })).toHaveCount(1);
  await expect(card(3).getByTestId('ticket-same-game')).toBeVisible();
  await expect(cards.filter({ has: page.getByTestId('ticket-shot-repeat') })).toHaveCount(2);
  await expect(card(5)).toContainText('not placed');

  // sorting and filters
  const order = () => cards.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-number'))));
  await page.getByLabel('Sort tickets').selectOption('odds');
  expect(await order()).toEqual([4, 5, 1, 2, 3]); // 48, 36, 16, 9.50, 9
  await page.getByRole('button', { name: /^Won/ }).click();
  await expect(cards).toHaveCount(1);
  await expect(card(2)).toBeVisible();
  await page.getByRole('button', { name: /^All/ }).click();
  await card(1).getByTestId('ticket-leg').filter({ hasText: `${tag} E` }).click();
  await expect(page.getByTestId('leg-filter')).toContainText(`${tag} E`);
  await expect(cards).toHaveCount(3);
  // the same PPs as rows
  await view.getByRole('button', { name: 'Rows' }).click();
  await expect(rows).toHaveCount(3);
  await view.getByRole('button', { name: 'Cards' }).click();

  // the choice survives a reload
  await page.reload();
  await page.getByRole('tab', { name: /Tickets/ }).click();
  await expect(cards).toHaveCount(5);
  await expect(rows).toHaveCount(0);

  // a PP can be edited from its card
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await card(2).getByRole('button', { name: 'Edit PP 2' }).click();
  await expect(page.getByRole('form', { name: 'Edit PP 2' })).toBeVisible();
});
