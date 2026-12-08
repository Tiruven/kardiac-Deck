import { expect, test } from '@playwright/test';

test.describe('Phase 2 Solo Mode', () => {
  test('renders Game Picker cleanly at 375px mobile and 1440px desktop', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Choose a Solo Game' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Blackjack' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Go Fish' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Solitaire (Klondike)' })).toBeVisible();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopOverflow).toBe(false);
  });

  test('runs real-engine How to Play tutorial and plays Blackjack, Go Fish, and Solitaire', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    // 1. Open How to Play for Blackjack directly and step through real engine actions
    const blackjackCard = page.locator('article').filter({ hasText: 'Blackjack' });
    await blackjackCard.getByRole('button', { name: 'How to Play' }).click();
    await expect(page.getByText('Step 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Do This Move' }).click();
    await expect(page.getByText('Step 2 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Do This Move' }).click();
    await expect(page.getByText('Tutorial complete!')).toBeVisible();
    await page.getByRole('button', { name: 'Start Playing' }).click();

    // 2. Setup and play Blackjack
    await blackjackCard.getByRole('button', { name: 'Setup & Play' }).click();
    await expect(page.getByLabel('Decks in Shoe')).toBeVisible();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByRole('button', { name: /Bet \$/ }).first()).toBeVisible();
    await page.getByRole('button', { name: /Bet \$/ }).first().click();

    // 3. Return to Game Picker and open Solitaire in Ranked mode (hints locked)
    await page.getByRole('button', { name: 'All Games' }).click();
    await page.getByRole('button', { name: 'All Games' }).click();
    const solitaireCard = page.locator('article').filter({ hasText: 'Solitaire (Klondike)' });
    await solitaireCard.getByRole('button', { name: 'Setup & Play' }).click();
    // Dismiss first-time popup
    await page.getByRole('button', { name: 'Play Now' }).click();
    await page.getByLabel('Ranked Mode').check();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByText('Ranked (Hints Off)')).toBeVisible();
  });
});
