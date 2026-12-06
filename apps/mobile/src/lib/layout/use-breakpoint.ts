import { breakpointForWidth, type BreakpointName } from '@renoroute/shared/layout/breakpoints';
import { Platform, useWindowDimensions } from 'react-native';

export type BreakpointState = {
  width: number;
  height: number;
  breakpoint: BreakpointName;
  isWeb: boolean;
  isCompact: boolean;
  isMedium: boolean;
  isWide: boolean;
  /** Web medium/wide only — never true on native, even on a large window. */
  useDesktopLayout: boolean;
  /** Web wide (≥1200) only. */
  useWideLayout: boolean;
};

/**
 * Single source of truth for responsive layout.
 * Compact &lt;768, medium 768–1199, wide ≥1200. Prefer this over ad-hoc width checks.
 */
export function useBreakpoint(): BreakpointState {
  const { width, height } = useWindowDimensions();
  const breakpoint = breakpointForWidth(width);
  const isWeb = Platform.OS === 'web';
  return {
    width,
    height,
    breakpoint,
    isWeb,
    isCompact: breakpoint === 'compact',
    isMedium: breakpoint === 'medium',
    isWide: breakpoint === 'wide',
    useDesktopLayout: isWeb && breakpoint !== 'compact',
    useWideLayout: isWeb && breakpoint === 'wide',
  };
}
