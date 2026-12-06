import { Redirect } from 'expo-router';
import { View } from 'react-native';

import { DashboardScreen } from '@/features/dashboard/dashboard-screen';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';
import { AppSidebar } from '@/lib/layout/app-sidebar';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

/** Browser harness: dashboard + desktop sidebar without a real session. */
export default function E2eDashboardRoute() {
  const { useDesktopLayout } = useBreakpoint();
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }

  const screen = (
    <DashboardScreen
      homeLabel="12 Maple St"
      offline={false}
      onNext={() => undefined}
      onOpenAccount={() => undefined}
      onOpenRebates={() => undefined}
      percent={40}
      state="intake_partial"
    />
  );

  if (!useDesktopLayout) {
    return (
      <View className="flex-1" testID="e2e-dashboard">
        {screen}
      </View>
    );
  }

  return (
    <View className="flex-1 flex-row bg-background" testID="e2e-dashboard">
      <AppSidebar />
      <View className="min-w-0 flex-1">{screen}</View>
    </View>
  );
}
