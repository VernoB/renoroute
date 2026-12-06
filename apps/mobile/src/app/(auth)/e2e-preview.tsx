import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { FreePreviewScreen } from '@/features/preview/free-preview-screen';
import type { FreePreviewView } from '@/features/preview/free-preview';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

const fixture: FreePreviewView = {
  estimates: [
    {
      measure: 'air_sealing',
      cost: { low: 400, high: 1200 },
      annualSavingsCad: { low: 180, high: 432 },
      basis: 'benchmark:NB:air_sealing',
      confidence: 'high',
      missing: [],
    },
    {
      measure: 'smart_thermostat',
      cost: { low: 200, high: 400 },
      annualSavingsCad: { low: 90, high: 220 },
      basis: 'benchmark:NB:smart_thermostat',
      confidence: 'medium',
      missing: [],
    },
    {
      measure: 'windows',
      cost: { low: 800, high: 1400 },
      annualSavingsCad: { low: 120, high: 300 },
      basis: 'benchmark:NB:windows',
      confidence: 'medium',
      missing: [],
    },
  ],
  totalCost: { low: 1400, high: 3000 },
  totalSavings: { low: 390, high: 952 },
};

/** Browser-only harness for desktop layout screenshots of a result screen. */
export default function E2ePreviewRoute() {
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }

  return (
    <View className="flex-1" testID="e2e-preview">
      <FreePreviewScreen onContinue={() => undefined} view={fixture} />
    </View>
  );
}
