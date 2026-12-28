// BT-287: a day's note on a line of its own right under the day's bar: every word of it, written in place.
import { createBet, expect, saved, test } from './helpers';

const DAY = '2000-01-05';
const NEXT = '2000-01-04';

test('BT-287: a long note shows whole under the bar, which keeps its height; edited in place; the arrows skip it', async ({ page, request, tag }) => {
  const ids: string[] = [];
  for (const date of [NEXT, DAY]) for (const n of [2, 1]) ids.unshift((await createBet(request, { placedDate: date, gameDate: date, betText: `${tag} ${date} n${n}`, stake: 10, odds: 2 })).id);
  const text = `${tag} tv broke, lost actual money, missed out on live shit, who cares man its ${'fine and '.repeat(40)}`.slice(0, 299) + '.';
  expect(text).toHaveLength(300);
  const put = (t: string) => request.put('/api/day-notes', { data: { date: DAY, text: t } });
  try {
    expect((await put(text)).ok()).toBe(true);
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto('/');
    await page.getByLabel('Search bets').fill(tag);
    await page.getByLabel('Search bets').blur();
    await expect(page.getByTestId('bet-row')).toHaveCount(4);
    const band = (date: string) => page.locator(`[data-testid=day-header][data-date="${date}"]`).getByTestId('day-band');
    const line = page.getByTestId('day-note-line');
    const note = line.getByTestId('day-note-text');
    await expect(line).toHaveCount(1);
    await expect(note).toHaveText(text);
    // whole: wrapped on more than one line, nothing cut or running out
    const look = await note.evaluate((e) => ({ fits: e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight, lines: e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight) }));
    expect(look.fits).toBe(true);
    expect(look.lines).toBeGreaterThan(1.5);
    await expect(band(DAY)).not.toContainText('tv broke');
    await expect(band(DAY).getByTestId('day-note-chip')).toHaveText('✎');
    const [a, b, l] = [(await band(DAY).boundingBox())!, (await band(NEXT).boundingBox())!, (await line.boundingBox())!];
    expect(a.height).toBe(b.height);
    expect(Math.abs(l.y - (a.y + a.height))).toBeLessThanOrEqual(2);
    expect(l.y + l.height).toBeLessThanOrEqual((await page.getByTestId('bet-row').first().boundingBox())!.y + 1);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-287.png` });

    // the arrows go over the bets, in order
    const keys = await page.getByTestId('bet-row').evaluateAll((els) => els.map((e) => e.getAttribute('data-key')));
    const seen: (string | null)[] = [];
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('ArrowDown');
      seen.push(await page.locator('[data-testid=bet-row][data-selected]').getAttribute('data-key'));
    }
    expect(seen).toEqual(keys);
    expect(new Set(keys).size).toBe(ids.length);

    // a click edits it there; a click away saves
    await note.click();
    const input = page.getByTestId('day-note-input');
    await expect(input).toBeFocused();
    await expect(line.getByTestId('day-note-input')).toHaveValue(text);
    await input.fill(`${tag} short now`);
    await page.getByTestId('day-label').first().click();
    await expect(note).toHaveText(`${tag} short now`);
    await saved(page);

    // the ✎ writes one on a day without
    await band(NEXT).getByTestId('day-note-chip').click();
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(line).toHaveCount(1);

    // it scrolls away with the rows; the ✎ of the bar still stuck brings it back in sight, clear of the bar
    await page.setViewportSize({ width: 1280, height: 400 });
    await page.getByTestId('bet-row').nth(1).evaluate((e) => window.scrollTo(0, window.scrollY + e.getBoundingClientRect().top - 150));
    const bar = (await band(DAY).boundingBox())!;
    expect((await line.boundingBox())!.y).toBeLessThan(bar.y + bar.height);
    await band(DAY).getByTestId('day-note-chip').click();
    await expect(input).toBeFocused();
    const at = (await input.boundingBox())!;
    const over = (await band(DAY).boundingBox())!;
    expect(at.y).toBeGreaterThanOrEqual(over.y + over.height - 1);
  } finally {
    await put('');
  }
});
