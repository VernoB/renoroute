import { Stack } from 'expo-router';
import { View } from 'react-native';

import { AreaGate } from '@/lib/auth/area-gate';
import { useAuth } from '@/lib/auth/session-provider';
import { AppSidebar } from '@/lib/layout/app-sidebar';
import { useBreakpoint } from '@/lib/layout/use-breakpoint';

export default function AppLayout() {
  const auth = useAuth();
  const { useDesktopLayout } = useBreakpoint();

  return (
    <AreaGate area="app" hasSession={auth.hasSession} ready={auth.ready} role={auth.role}>
      {useDesktopLayout ? (
        <View className="flex-1 flex-row bg-background" testID="app-desktop-shell">
          <AppSidebar />
          <View className="min-w-0 flex-1" testID="app-desktop-main">
            <Stack screenOptions={{ headerShown: false }} />
          </View>
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false }} />
      )}
    </AreaGate>
  );
}
