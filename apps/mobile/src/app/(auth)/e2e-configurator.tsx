import { Redirect } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { RoomConfigurator } from '@/features/configurator/room-configurator';
import { isE2eHarnessEnabled } from '@/lib/auth/e2e-harness';

const e2eEnabled = isE2eHarnessEnabled({
  e2eFlag: process.env.EXPO_PUBLIC_E2E,
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
});

export default function E2eConfiguratorRoute() {
  const [saved, setSaved] = useState(false);
  if (!e2eEnabled) {
    return <Redirect href="/(auth)/welcome" />;
  }
  return (
    <View testID="e2e-configurator">
      <RoomConfigurator
        locale="en"
        onSave={async () => {
          setSaved(true);
          return 'saved';
        }}
        roomId="kitchen"
      />
      {saved ? <View testID="e2e-configurator-saved" /> : null}
    </View>
  );
}
