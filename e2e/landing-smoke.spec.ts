import { expect, test } from '@playwright/test';

test('French landing loads without the provisional name', async ({ page }) => {
  await page.goto('/?lang=fr');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const html = await page.content();
  expect(html).toContain('Nouvelle-Écosse');
  expect(html).toContain('RenoRoute');
  expect(html).not.toContain('RénoRoute');
  expect(html).not.toContain('nom provisoire');
  expect(html).not.toContain('renoroute-landing');
});

test('English landing loads and mentions Nova Scotia', async ({ page }) => {
  await page.goto('/?lang=en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('right rebates');
  const html = await page.content();
  expect(html).toContain('Nova Scotia');
  expect(html).toContain('RenoRoute');
  expect(html).not.toContain('RénoRoute');
  expect(html).not.toContain('nom provisoire');
  expect(html).not.toContain('working name');
  expect(html).not.toContain('renoroute-landing');
});
