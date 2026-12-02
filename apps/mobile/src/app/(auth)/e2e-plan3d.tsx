import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { isPlan3dEnabled } from '@/features/plan3d/flags';
import { Plan3dScreen } from '@/features/plan3d/plan3d-screen';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

export default function E2ePlan3dRoute() {
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }
  if (!isPlan3dEnabled()) {
    return (
      <View accessibilityRole="text" testID="e2e-plan3d-disabled">
        <Plan3dScreen enabled={false} />
      </View>
    );
  }
  return (
    <View testID="e2e-plan3d">
      <Plan3dScreen enabled />
    </View>
  );
}
