export async function readFunctionError(
  error: { context?: unknown } | null,
): Promise<{ reason: string } | null> {
  const context = error?.context;
  if (!context || typeof context !== 'object' || !('json' in context)) {
    return null;
  }
  const response = context as { json: () => Promise<unknown> };
  try {
    const body = await response.json();
    if (body && typeof body === 'object' && 'reason' in body && typeof body.reason === 'string') {
      return { reason: body.reason };
    }
  } catch {
    return null;
  }
  return null;
}
