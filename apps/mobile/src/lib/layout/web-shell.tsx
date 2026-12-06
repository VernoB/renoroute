import type { ReactNode } from 'react';
import { View } from 'react-native';

import { shellClassName, shellInnerClassName, shellInnerStyle } from './screen-layout';
import { useBreakpoint } from './use-breakpoint';

/** Full-bleed Expo Router tree on web. Native and compact are unchanged. */
export function WebShell({ children }: { children: ReactNode }) {
  const { useDesktopLayout } = useBreakpoint();
  return (
    <View className={shellClassName(useDesktopLayout)} testID="web-shell">
      <View
        className={shellInnerClassName(useDesktopLayout)}
        style={shellInnerStyle(useDesktopLayout)}
      >
        {children}
      </View>
    </View>
  );
}
