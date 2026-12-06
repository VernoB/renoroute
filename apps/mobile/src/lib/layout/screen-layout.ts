import type { ViewStyle } from 'react-native';

import { WEB_FLOW_MAX_WIDTH, WEB_SHELL_MAX_WIDTH } from '@renoroute/shared/layout/breakpoints';

const FLOW_PAD = 'gap-4 px-4 pb-8 pt-6';

/** Scroll/content class for standard flow screens (auth, intake, plan, rebates). */
export function flowContentClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return FLOW_PAD;
  }
  return `${FLOW_PAD} w-full`;
}

/** Inline style so web export honors the flow max-width (NativeWind on contentContainer is unreliable). */
export function flowContentStyle(useDesktopLayout: boolean): ViewStyle | undefined {
  if (!useDesktopLayout) {
    return undefined;
  }
  return {
    width: '100%',
    maxWidth: WEB_FLOW_MAX_WIDTH,
    alignSelf: 'center',
  };
}

/** Outer shell class: centers the app column on web medium/wide. */
export function shellClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return 'flex-1 bg-background';
  }
  return 'flex-1 items-center bg-background';
}

export function shellInnerClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return 'flex-1';
  }
  return 'flex-1 w-full px-6';
}

export function shellInnerStyle(useDesktopLayout: boolean): ViewStyle | undefined {
  if (!useDesktopLayout) {
    return undefined;
  }
  return {
    width: '100%',
    maxWidth: WEB_SHELL_MAX_WIDTH,
  };
}

/** Multi-column list grid for result / rebate cards on wide web. */
export function resultGridClassName(useWideLayout: boolean): string {
  if (!useWideLayout) {
    return 'gap-4';
  }
  return 'flex-row flex-wrap gap-4';
}

export function resultCardClassName(useWideLayout: boolean): string {
  if (!useWideLayout) {
    return 'min-h-[44px] gap-1 rounded-lg bg-surface p-4 shadow-1';
  }
  return 'min-h-[44px] gap-1 rounded-lg bg-surface p-4 shadow-1';
}

export function resultCardStyle(useWideLayout: boolean): ViewStyle | undefined {
  if (!useWideLayout) {
    return undefined;
  }
  return {
    width: '48%',
    flexGrow: 0,
    flexShrink: 0,
  };
}
