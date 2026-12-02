export function isPlan3dEnabled(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): boolean {
  return env.EXPO_PUBLIC_PLAN3D_ENABLED === '1';
}
