import { expect, test } from '@playwright/test';

test.describe('Phase 1 Sandbox', () => {
  test('renders cleanly at 375px mobile width and 1440px desktop width without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/?view=sandbox');
    await expect(page.getByRole('heading', { name: 'Card Game Collection' })).toBeVisible();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(mobileOverflow).toBe(false);

    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopOverflow).toBe(false);
    await expect(page.getByText('Game Rules (Schema-Driven)')).toBeVisible();
  });

  test('validates schema-driven settings, toggles visuals, and plays a round with replay', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?view=sandbox');

    // Reject invalid settings value
    const decksInput = page.getByLabel('Decks');
    await decksInput.fill('99');
    await expect(page.getByRole('alert')).toBeVisible();

    // Apply valid preset
    await page.getByRole('button', { name: 'Quick' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);

    // Switch animation speed to Skip and toggle theme
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: 'Light' }).click();
    await expect(page.getByRole('button', { name: 'Dark' })).toBeVisible();

    // Play a card in the human hand
    await page.getByTestId('human-hand').locator('button').first().click();

    await expect(page.getByText(/Round winner:|Round ended in a tie|Match Over!/)).toBeVisible();

    // Verify replay from seed
    await page.getByRole('button', { name: 'Replay Seed' }).click();
    await expect(page.getByText('Replay check passed: identical state and events from seed.')).toBeVisible();
  });
});
