import type { ViewStyle } from 'react-native';

import {
  WEB_FLOW_MAX_WIDTH,
  WEB_MAIN_MAX_WIDTH,
  WEB_SHELL_MAX_WIDTH,
} from '@renoroute/shared/layout/breakpoints';

const FLOW_PAD = 'gap-4 px-4 pb-8 pt-6';
const MAIN_PAD = 'gap-4 px-6 pb-10 pt-8';

/** Scroll/content class for standard flow screens (auth, intake, OTP). */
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

/** Signed-in app content: wider main column on desktop (not the 640 flow). */
export function mainContentClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return FLOW_PAD;
  }
  return `${MAIN_PAD} w-full`;
}

export function mainContentStyle(useDesktopLayout: boolean): ViewStyle | undefined {
  if (!useDesktopLayout) {
    return undefined;
  }
  return {
    width: '100%',
    maxWidth: WEB_MAIN_MAX_WIDTH,
    alignSelf: 'flex-start',
  };
}

/**
 * Outer shell: full-bleed on desktop (no phone-frame centering).
 * Auth screens still center their own flow/main content.
 */
export function shellClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return 'flex-1 bg-background';
  }
  return 'flex-1 bg-background';
}

export function shellInnerClassName(useDesktopLayout: boolean): string {
  if (!useDesktopLayout) {
    return 'flex-1';
  }
  return 'flex-1 w-full';
}

export function shellInnerStyle(useDesktopLayout: boolean): ViewStyle | undefined {
  if (!useDesktopLayout) {
    return undefined;
  }
  return {
    width: '100%',
    maxWidth: undefined,
  };
}

/** @deprecated Kept for auth two-pane centering when a screen opts in. */
export function shellCenteredInnerStyle(useDesktopLayout: boolean): ViewStyle | undefined {
  if (!useDesktopLayout) {
    return undefined;
  }
  return {
    width: '100%',
    maxWidth: WEB_SHELL_MAX_WIDTH,
    alignSelf: 'center',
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
  return 'rr-card min-h-[44px] gap-1 rounded-lg bg-surface p-4 shadow-1';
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

/** Dashboard wide: two equal columns. */
export function dashboardColumnsClassName(useWideLayout: boolean): string {
  if (!useWideLayout) {
    return 'gap-4';
  }
  return 'flex-row flex-wrap items-start gap-4';
}

export function dashboardColumnStyle(useWideLayout: boolean): ViewStyle | undefined {
  if (!useWideLayout) {
    return undefined;
  }
  return {
    width: '48%',
    flexGrow: 1,
    flexShrink: 0,
    gap: 16,
  };
}

/** Plan/preview summary column beside the measure grid on wide. */
export function planWideRowClassName(useWideLayout: boolean): string {
  if (!useWideLayout) {
    return 'gap-4';
  }
  return 'flex-row flex-wrap items-start gap-6';
}

export function planSummaryStyle(useWideLayout: boolean): ViewStyle | undefined {
  if (!useWideLayout) {
    return undefined;
  }
  return {
    width: '34%',
    minWidth: 240,
    flexGrow: 0,
    gap: 12,
  };
}

export function planGridWrapStyle(useWideLayout: boolean): ViewStyle | undefined {
  if (!useWideLayout) {
    return undefined;
  }
  return {
    width: '62%',
    flexGrow: 1,
    minWidth: 320,
  };
}
