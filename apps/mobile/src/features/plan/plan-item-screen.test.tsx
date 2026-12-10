import { cleanup, fireEvent, render } from '@testing-library/react-native';

import i18n from '@/lib/i18n';

import { PlanItemScreen } from './plan-item-screen';

const locales = ['fr', 'en'] as const;

const copy = {
  fr: {
    disclaimer:
      "Ce plan n'est pas une évaluation énergétique officielle. Non affilié à Énergie NB.",
    cost: 'Coût estimé',
    savings: 'Économies annuelles',
    high: 'Confiance élevée',
    addPhotos: 'Ajouter des photos de cette zone',
  },
  en: {
    disclaimer: 'This plan is not an official energy evaluation. Not affiliated with NB Power.',
    cost: 'Estimated cost',
    savings: 'Annual savings',
    high: 'High confidence',
    addPhotos: 'Add photos of this area',
  },
} as const;

describe('PlanItemScreen', () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('fr');
  });

  describe.each(locales)('%s', (locale) => {
    it('shows the measure detail, ranges, confidence, and legal notice', async () => {
      await i18n.changeLanguage(locale);
      const view = await render(
        <PlanItemScreen
          item={{
            id: 'item-1',
            priority: 1,
            title: 'Air sealing',
            rationale: 'Leaks',
            costLowCad: 400,
            costHighCad: 1200,
            savingsLowCad: 180,
            savingsHighCad: 400,
            confidence: 'high',
          }}
        />,
      );
      const text = copy[locale];
      expect(view.getByText('Air sealing')).toBeTruthy();
      expect(view.getByText('Leaks')).toBeTruthy();
      expect(view.getByText(text.disclaimer)).toBeTruthy();
      expect(view.getByText(text.cost)).toBeTruthy();
      expect(view.getByText(text.savings)).toBeTruthy();
      expect(view.getByText(text.high)).toBeTruthy();
      expect(view.queryByTestId('visualize-before-after')).toBeNull();
    });

    it('shows the before/after card when a photo exists and keeps the plan if after is missing', async () => {
      await i18n.changeLanguage(locale);
      const view = await render(
        <PlanItemScreen
          afterUri={null}
          beforeUri="data:image/jpeg;base64,before"
          item={{
            id: 'item-1',
            priority: 1,
            title: 'Air sealing',
            rationale: 'Leaks',
            costLowCad: 400,
            costHighCad: 1200,
            savingsLowCad: 180,
            savingsHighCad: 400,
            confidence: 'high',
          }}
        />,
      );
      expect(view.getByTestId('visualize-before-after')).toBeTruthy();
      expect(view.getByText(copy[locale].disclaimer)).toBeTruthy();
    });

    it('offers the photo entry point and reports taps from the measure', async () => {
      await i18n.changeLanguage(locale);
      let added = 0;
      const view = await render(
        <PlanItemScreen
          item={{
            id: 'item-1',
            priority: 1,
            title: 'Air sealing',
            rationale: 'Leaks',
            costLowCad: 400,
            costHighCad: 1200,
            savingsLowCad: 180,
            savingsHighCad: 400,
            confidence: 'high',
          }}
          onAddPhotos={() => {
            added += 1;
          }}
        />,
      );
      const button = view.getByTestId('plan-item-add-photos');
      expect(button).toHaveTextContent(copy[locale].addPhotos);
      fireEvent.press(button);
      expect(added).toBe(1);
    });

    it('hides the photo entry point when no handler is provided', async () => {
      await i18n.changeLanguage(locale);
      const view = await render(
        <PlanItemScreen
          item={{
            id: 'item-1',
            priority: 1,
            title: 'Air sealing',
            rationale: 'Leaks',
            costLowCad: 400,
            costHighCad: 1200,
            savingsLowCad: 180,
            savingsHighCad: 400,
            confidence: 'high',
          }}
        />,
      );
      expect(view.queryByTestId('plan-item-add-photos')).toBeNull();
    });
  });
});
