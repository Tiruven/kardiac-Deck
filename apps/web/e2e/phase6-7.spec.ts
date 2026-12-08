import { expect, test } from '@playwright/test';

test.describe('Phase 6 & 7: Kardiac Deck, Satat, Romi & Famme P', () => {
  test('displays Kardiac Deck branding and Satat, Romi, Famme P on Solo Game Picker', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Kardiac Deck' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Satat' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Romi' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Famme P' })).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test('runs Satat 3-step How to Play tutorial and plays Solo Satat with Kreol signals', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const satatCard = page.locator('article').filter({ hasText: 'Satat' });
    await satatCard.getByRole('button', { name: 'How to Play' }).click();
    await expect(page.getByText('Step 1 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Do This Move' }).click();
    await expect(page.getByText('Step 2 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Do This Move' }).click();
    await expect(page.getByText('Step 3 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Do This Move' }).click();
    await expect(page.getByText('Tutorial complete!')).toBeVisible();
    await page.getByRole('button', { name: 'Start Playing' }).click();

    await satatCard.getByRole('button', { name: 'Setup & Play' }).click();
    await page.getByRole('button', { name: 'Start Match' }).click();

    await expect(page.getByRole('button', { name: 'Pilé' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Graté' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Viré' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lésé' })).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });

  test('opens Romi and Famme P configurable settings and launches solo matches cleanly', async ({
    page,
  }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (err) => pageErrors.push(err));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const romiCard = page.locator('article').filter({ hasText: 'Romi' });
    await romiCard.getByRole('button', { name: 'Setup & Play' }).click();
    await expect(page.getByLabel('Opening Meld Min Points [VERIFY]')).toBeVisible();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByText('Round 1')).toBeVisible();

    await page.getByRole('button', { name: 'All Games' }).click();
    await page.getByRole('button', { name: 'All Games' }).click();

    const fammeCard = page.locator('article').filter({ hasText: 'Famme P' });
    await fammeCard.getByRole('button', { name: 'Setup & Play' }).click();
    await expect(page.getByLabel('Pair Matching Rule [VERIFY]')).toBeVisible();
    await page.getByRole('button', { name: 'Start Match' }).click();
    await expect(page.getByText('Round 1')).toBeVisible();
    expect(pageErrors).toHaveLength(0);
  });
});
