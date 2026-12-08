import { expect, test } from '@playwright/test';

test.describe('Phase 5 Core Social Games', () => {
  test('displays all 4 new social games on the Solo Game Picker', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: "Texas Hold'em" })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cheat (BS)' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Dutch' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Prezidan / Trufes' })).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test("plays Texas Hold'em solo and toggles Hand Rankings cheat sheet", async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const holdemCard = page.locator('article').filter({ hasText: "Texas Hold'em" });
    await holdemCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Start Match' }).click();

    await expect(page.getByRole('button', { name: 'Hand Rankings' })).toBeVisible();
    await page.getByRole('button', { name: 'Hand Rankings' }).click();
    await expect(page.getByText('1. Royal Flush')).toBeVisible();
    await expect(page.getByText('10. High Card')).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test('plays Dutch solo with Mauritian 2x2 grid and initial peek', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');

    const dutchCard = page.locator('article').filter({ hasText: 'Dutch' });
    await dutchCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Start Match' }).click();

    const gridContainer = page.getByTestId('dutch-grid');
    await expect(gridContainer).toBeVisible();
    await expect(gridContainer.locator('.grid-cols-2')).toBeVisible();

    const peekBtn = page.getByRole('button', { name: 'Peek Cards 1 & 2' });
    await expect(peekBtn).toBeVisible();
    await peekBtn.click();

    await expect(page.getByRole('button', { name: 'Draw Stock' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Take Discard' })).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test('loads Cheat (BS) and Prezidan (Trufes) solo tables cleanly', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const cheatCard = page.locator('article').filter({ hasText: 'Cheat (BS)' });
    await cheatCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByText(/Required Rank:/)).toBeVisible();

    await page.getByRole('button', { name: 'All Games' }).click();
    await page.getByRole('button', { name: 'All Games' }).click();

    const prezCard = page.locator('article').filter({ hasText: 'Prezidan / Trufes' });
    await prezCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByText('Round 1')).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });
});
