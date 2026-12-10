import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

const mediaDir = path.join(process.cwd(), 'docs', 'media', 'web-desktop-layout');
const appBase = '/app';

const viewports = [
  { name: 'compact-390', width: 390, height: 844 },
  { name: 'medium-1024', width: 1024, height: 768 },
  { name: 'wide-1440', width: 1440, height: 900 },
] as const;

async function openSignedOut(page: Page, route: string) {
  const suffix = route.startsWith('/') ? route : `/${route}`;
  await page.goto(`${appBase}${suffix}`);
}

async function shot(page: Page, label: string, viewportName: string) {
  await page.screenshot({
    path: path.join(mediaDir, `${label}-${viewportName}.png`),
    fullPage: true,
  });
}

for (const viewport of viewports) {
  test.describe(`desktop layout @ ${viewport.name}`, () => {
    test.use({
      locale: 'en-CA',
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
      isMobile: viewport.width < 768,
      hasTouch: viewport.width < 768,
    });

    test(`welcome ${viewport.name}`, async ({ page }) => {
      await openSignedOut(page, '/');
      await expect(page.getByTestId('app-ready')).toBeVisible();
      await expect(page.getByTestId('onboarding-art')).toBeVisible();
      await expect(page.getByTestId('auth-start')).toBeVisible();
      await expect(page.getByTestId('onboarding-next')).toBeVisible();
      await expect(page.getByTestId('onboarding-dot-0')).toBeVisible();
      if (viewport.width >= 768) {
        await expect(page.getByTestId('welcome-desktop-nav')).toBeVisible();
        await expect(page.getByTestId('welcome-disclaimer')).toBeVisible();
        const startBox = await page.getByTestId('auth-start').boundingBox();
        expect(startBox?.width ?? 0).toBeGreaterThanOrEqual(280);
      } else {
        await expect(page.getByTestId('welcome-desktop-nav')).toHaveCount(0);
        await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
      }
      await shot(page, 'welcome', viewport.name);
    });

    test(`auth sign-in ${viewport.name}`, async ({ page }) => {
      await openSignedOut(page, '/sign-in');
      await expect(page.getByTestId('auth-brand')).toBeVisible();
      await expect(page.getByTestId('auth-email')).toBeVisible();
      await expect(
        page.getByTestId('auth-motion-full').or(page.getByTestId('auth-motion-reduced')),
      ).toBeVisible();
      await shot(page, 'auth-sign-in', viewport.name);
    });

    test(`result preview ${viewport.name}`, async ({ page }) => {
      await openSignedOut(page, '/e2e-preview');
      await expect(page.getByTestId('e2e-preview')).toBeVisible();
      await expect(page.getByTestId('free-preview')).toBeVisible();
      await shot(page, 'result-preview', viewport.name);
    });

    test(`dashboard shell ${viewport.name}`, async ({ page }) => {
      await openSignedOut(page, '/e2e-dashboard');
      await expect(page.getByTestId('e2e-dashboard')).toBeVisible();
      await expect(page.getByTestId('dashboard-screen')).toBeVisible();
      if (viewport.width >= 768) {
        await expect(page.getByTestId('app-sidebar')).toBeVisible();
        await expect(page.getByTestId('nav-home')).toBeVisible();
        await expect(page.getByTestId('nav-plan')).toBeVisible();
        await expect(page.getByTestId('nav-photos')).toBeVisible();
        await expect(page.getByTestId('nav-rebates')).toBeVisible();
        await expect(page.getByTestId('nav-account')).toBeVisible();
      } else {
        await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
      }
      await shot(page, 'dashboard', viewport.name);
    });

    test(`plan shell ${viewport.name}`, async ({ page }) => {
      await openSignedOut(page, '/e2e-plan');
      await expect(page.getByTestId('e2e-plan')).toBeVisible();
      await expect(page.getByTestId('plan-screen')).toBeVisible();
      await expect(page.getByTestId('plan-item-1')).toBeVisible();
      await expect(page.getByTestId('plan-add-photos')).toBeVisible();
      if (viewport.width >= 768) {
        await expect(page.getByTestId('app-sidebar')).toBeVisible();
      } else {
        await expect(page.getByTestId('app-sidebar')).toHaveCount(0);
      }
      await shot(page, 'plan', viewport.name);
    });
  });
}
