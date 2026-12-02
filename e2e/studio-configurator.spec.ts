import { expect, test } from '@playwright/test';

const appBase = '/renoroute/app';

test.describe('English studio and configurator', () => {
  test.use({ locale: 'en-CA', viewport: { width: 390, height: 844 } });

  test('configurator saves a finish and survives a reload', async ({ page }) => {
    await page.goto(`${appBase}/e2e-configurator`);
    await expect(page.getByTestId('e2e-configurator')).toBeVisible();
    await page.getByTestId('finish-kitchen-wall-sage-green').click();
    await page.getByTestId('configurator-save').click();
    await expect(page.getByText('Design saved on this device and in your account.')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('e2e-configurator')).toBeVisible();
  });

  test('studio shows the inspiration caption and an empty balance', async ({ page }) => {
    await page.goto(`${appBase}/e2e-studio`);
    await page.getByTestId('studio-room-kitchen').click();
    await page.getByTestId('studio-photo-photo-1').click();
    await page.getByTestId('studio-continue').click();
    await page.getByTestId('studio-brief').fill('lighter cabinets');
    await page.getByTestId('studio-ask').click();
    await page.getByTestId('studio-generate').click();
    await expect(
      page.getByText(
        'AI-generated inspiration image. Not a quote, an estimate, or a guaranteed result of the work.',
      ),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('studio-screen')).toBeVisible();

    await page.goto(`${appBase}/e2e-studio?mode=empty`);
    await page.getByTestId('studio-room-kitchen').click();
    await page.getByTestId('studio-photo-photo-1').click();
    await page.getByTestId('studio-continue').click();
    await page.getByTestId('studio-brief').fill('lighter cabinets');
    await page.getByTestId('studio-ask').click();
    await page.getByTestId('studio-generate').click();
    await expect(page.getByTestId('studio-reason')).toContainText('There are no credits left.');
  });
});

test.describe('French studio and configurator', () => {
  test.use({ locale: 'fr-CA', viewport: { width: 360, height: 640 } });

  test('configurator and studio copy are French', async ({ page }) => {
    await page.goto(`${appBase}/e2e-configurator`);
    await expect(page.getByText('Enregistrer ce design')).toBeVisible();
    await page.goto(`${appBase}/e2e-studio`);
    await expect(page.getByText('Générer')).toBeHidden();
    await page.getByTestId('studio-room-kitchen').click();
    await page.getByTestId('studio-photo-photo-1').click();
    await page.getByTestId('studio-continue').click();
    await page.getByTestId('studio-brief').fill('armoires plus claires');
    await page.getByTestId('studio-ask').click();
    await expect(page.getByText('Générer')).toBeVisible();
  });
});

test.describe('3D route gating', () => {
  test.use({ locale: 'en-CA', viewport: { width: 390, height: 844 } });

  test('plan3d stays hidden when the flag is off', async ({ page }) => {
    await page.goto(`${appBase}/e2e-plan3d`);
    await expect(page.getByTestId('e2e-plan3d-disabled')).toBeAttached();
    await expect(page.getByTestId('plan3d-screen')).toHaveCount(0);
    await expect(page.getByTestId('e2e-plan3d')).toHaveCount(0);
  });
});
