export function isStudioEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.EXPO_PUBLIC_STUDIO_ENABLED === '1';
}

export function isConfiguratorEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.EXPO_PUBLIC_CONFIGURATOR_ENABLED === '1';
}
