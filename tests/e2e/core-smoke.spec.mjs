import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.clear());
});

test('landing, theme, navigation, and public routes render without browser errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Convert with confidence/i })).toBeVisible();
  await page.getByRole('button', { name: 'Launch Studio' }).click();
  await expect(page.getByLabel('Python Source Editor')).toBeVisible();
  await page.getByRole('button', { name: 'Toggle Theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Code Analysis' }).click();
  await expect(page.getByRole('heading', { name: 'Code Analysis' })).toBeVisible();

  await page.goto('/login');
  await expect(page.locator('form').getByRole('button', { name: 'Sign In' })).toBeVisible();
  await page.goto('/ast-diff');
  await expect(page.getByRole('heading', { name: 'Code Comparison' })).toBeVisible();
  await expect(page.getByText(/static heuristics/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('core conversion journey creates Java without claiming sandbox verification', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Launch Studio' }).click();
  await page.getByLabel('Python Source Editor').fill('print("Hello acceptance")');
  await page.getByLabel('Run Options').click();
  await page.getByRole('button', { name: 'Convert Only (No Sandbox)' }).click();

  const javaEditor = page.getByLabel('Java Output Editor');
  await expect(javaEditor).toHaveValue(/System\.out\.println\("Hello acceptance"\);/, { timeout: 20_000 });
  await expect(page.getByText(/Not executed yet/).first()).toBeVisible();
});

test('mobile landing and studio stay within the viewport', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('mobile'), 'Mobile-specific layout assertion');
  await page.goto('/');
  await page.getByRole('button', { name: 'Launch Studio' }).click();
  await expect(page.getByLabel('Python Source Editor')).toBeVisible();
  const dimensions = await page.evaluate(() => ({ width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width + 1);
});
