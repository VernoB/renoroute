import { Redirect, useRouter } from 'expo-router';
import { View } from 'react-native';

import { PlanScreen } from '@/features/plan/plan-screen';
import type { PlanView } from '@/features/plan/plan-view';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';
import { AppSidebar } from '@/lib/layout/app-sidebar';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

const fixture: PlanView = {
  id: 'plan-e2e',
  unlocked: true,
  totalCostLowCad: 4000,
  totalCostHighCad: 9000,
  annualSavingsLowCad: 400,
  annualSavingsHighCad: 800,
  rebateLowCad: 200,
  rebateHighCad: 500,
  items: [
    {
      id: 'item-1',
      priority: 1,
      title: 'Air sealing',
      rationale: 'Leaks',
      costLowCad: 400,
      costHighCad: 1200,
      savingsLowCad: 180,
      savingsHighCad: 400,
      confidence: 'high',
    },
    {
      id: 'item-2',
      priority: 2,
      title: 'Attic insulation',
      rationale: 'Thin attic',
      costLowCad: 2800,
      costHighCad: 5600,
      savingsLowCad: 200,
      savingsHighCad: 400,
      confidence: 'medium',
    },
    {
      id: 'item-3',
      priority: 3,
      title: 'Windows',
      rationale: 'Old sashes',
      costLowCad: 8000,
      costHighCad: 14000,
      savingsLowCad: 100,
      savingsHighCad: 200,
      confidence: 'low',
    },
  ],
};

/** Browser harness: plan multi-column + desktop sidebar without a real session. */
export default function E2ePlanRoute() {
  const { useDesktopLayout } = useBreakpoint();
  const router = useRouter();
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }

  const screen = (
    <PlanScreen
      onAddPhotos={() => {
        router.push('/(app)/photos');
      }}
      onOpenItem={() => undefined}
      onUnlock={() => undefined}
      plan={fixture}
      province="NB"
    />
  );

  if (!useDesktopLayout) {
    return (
      <View className="flex-1" testID="e2e-plan">
        {screen}
      </View>
    );
  }

  return (
    <View className="flex-1 flex-row bg-background" testID="e2e-plan">
      <AppSidebar />
      <View className="min-w-0 flex-1">{screen}</View>
    </View>
  );
}
