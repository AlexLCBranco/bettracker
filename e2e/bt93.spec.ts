// BT-93: one note per day, the same on the Calendar's day panel (and its cell's Note button) and on the Bets day
// header; Enter or a click away saves, Ctrl+Z takes the change back, empty text removes it.
import { createBet, expect, saved, test, viewMenu } from './helpers';

const DAY = '2000-04-12';

test('BT-93: a day note written on the Calendar shows on Bets and back; click-away saves; undo', async ({ page, request, tag }) => {
  await createBet(request, { betText: `${tag} the bet`, placedDate: DAY, gameDate: DAY });
  try {
    await page.goto('/analytics');
    await (await viewMenu(page)).getByRole('radio', { name: 'Real R$' }).click();
    await page.keyboard.press('Escape');
    await page.goto('/analytics?tab=calendar&month=2000-04');
    const cell = page.locator(`[data-testid=cal-cell][data-date="${DAY}"]`);
    const panel = page.getByTestId('day-panel');
    await expect(cell.getByTestId('cal-btn-note')).toHaveCount(0);

    // write it on the Calendar: Enter saves (Shift+Enter is a new line)
    await cell.getByTestId('cal-day').click();
    await panel.getByTestId('day-note-add').click();
    await page.getByTestId('day-note-input').fill(`${tag} first line`);
    await page.getByTestId('day-note-input').press('Shift+Enter');
    await page.getByTestId('day-note-input').pressSequentially('second line');
    await page.getByTestId('day-note-input').press('Enter');
    await expect(panel.getByTestId('day-note-text')).toHaveText(`${tag} first line\nsecond line`);
    await expect(cell.getByTestId('cal-btn-note')).toHaveAttribute('title', `Note: ${tag} first line`);
    await saved(page);

    // the Note button opens the panel (never closes it)
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await cell.getByTestId('cal-btn-note').click();
    await expect(panel.getByTestId('day-note-text')).toContainText('second line');

    // the Bets page has it whole on a line under the day's bar (BT-287); a click opens it there, a click away saves the change
    await page.goto(`/?day=${DAY}`);
    const line = page.getByTestId('day-note-line').getByTestId('day-note-text');
    await expect(line).toHaveText(`${tag} first line\nsecond line`);
    await line.click();
    await expect(page.getByTestId('day-note-input')).toHaveValue(`${tag} first line\nsecond line`);
    await page.getByTestId('day-note-input').fill(`${tag} changed on Bets`);
    await page.getByTestId('day-label').first().click();
    await expect(page.getByTestId('day-note-input')).toHaveCount(0);
    await expect(line).toHaveText(`${tag} changed on Bets`);
    await saved(page);

    // one Ctrl+Z puts the note back as it was
    await page.keyboard.press('Control+z');
    await expect(line).toHaveText(`${tag} first line\nsecond line`);
    await saved(page);
    // the server has it too, and the Calendar shows the same
    await page.goto('/analytics?tab=calendar&month=2000-04');
    await cell.getByTestId('cal-btn-note').click();
    await expect(panel.getByTestId('day-note-text')).toHaveText(`${tag} first line\nsecond line`);

    // emptying it removes the note everywhere; Esc leaves a note as it was
    await panel.getByTestId('day-note-text').click();
    await page.getByTestId('day-note-input').fill('typed then dropped');
    await page.getByTestId('day-note-input').press('Escape');
    await expect(panel.getByTestId('day-note-text')).toHaveText(`${tag} first line\nsecond line`);
    await expect(panel).toBeVisible();
    await panel.getByTestId('day-note-text').click();
    await page.getByTestId('day-note-input').fill('');
    await page.getByTestId('day-note-input').press('Enter');
    await expect(panel.getByTestId('day-note-add')).toBeVisible();
    await expect(cell.getByTestId('cal-btn-note')).toHaveCount(0);
    await saved(page);
    await page.goto(`/?day=${DAY}`);
    await expect(page.locator(`[data-testid=day-header][data-date="${DAY}"]`).getByTestId('day-note-chip')).toHaveAttribute('title', 'Add a note for this day');
    await expect(page.getByTestId('day-note-line')).toHaveCount(0);
    const notes = (await (await request.get('/api/day-notes')).json()) as { date: string }[];
    expect(notes.filter((n) => n.date === DAY)).toEqual([]);
  } finally {
    // throwaway data: the test's day ends with no note, whatever happened above
    await request.put('/api/day-notes', { data: { date: DAY, text: '' } });
  }
});
