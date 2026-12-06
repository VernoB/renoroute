/** Shared layout breakpoints for the Expo web desktop shell. Native always uses compact chrome. */

export const BREAKPOINT = {
  /** Width below this is compact (phone). */
  compactMax: 767,
  /** Width from 768 through this is medium (tablet / small desktop). */
  mediumMax: 1199,
} as const;

export type BreakpointName = 'compact' | 'medium' | 'wide';

/** Max width of the legacy centered web shell (auth / marketing two-pane). */
export const WEB_SHELL_MAX_WIDTH = 1120;

/** Max width of the signed-in main column beside the desktop sidebar. */
export const WEB_MAIN_MAX_WIDTH = 960;

/** Fixed width of the persistent desktop app sidebar. */
export const WEB_SIDEBAR_WIDTH = 240;

/** Max width of form / OTP / intake cards on medium/wide. */
export const WEB_FLOW_MAX_WIDTH = 640;

/** Max width of primary CTA buttons sitting side-by-side on the welcome wide layout. */
export const WEB_WELCOME_CTA_MAX_WIDTH = 320;

/** Minimum width so welcome CTAs fill their column instead of shrink-wrapping. */
export const WEB_WELCOME_CTA_MIN_WIDTH = 280;

export function breakpointForWidth(width: number): BreakpointName {
  if (!Number.isFinite(width) || width < 768) {
    return 'compact';
  }
  if (width < 1200) {
    return 'medium';
  }
  return 'wide';
}
