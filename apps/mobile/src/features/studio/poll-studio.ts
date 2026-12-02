import type { StudioClient, StudioImage } from './studio-client';

export async function pollStudioUntilDone(
  client: Pick<StudioClient, 'get'>,
  sessionId: string,
  options: {
    intervalMs?: number;
    maxMs?: number;
    signal?: { aborted: boolean };
    onUpdate?: (images: StudioImage[], balance: number) => void;
  } = {},
): Promise<{ images: StudioImage[]; balance: number } | null> {
  const intervalMs = options.intervalMs ?? 3000;
  const maxMs = options.maxMs ?? 180_000;
  const started = Date.now();
  let delay = intervalMs;
  while (Date.now() - started < maxMs) {
    if (options.signal?.aborted) {
      return null;
    }
    const result = await client.get(sessionId);
    if (!result.ok) {
      return null;
    }
    options.onUpdate?.(result.images, result.balance);
    const pending = result.images.some((image) => image.status === 'pending');
    if (!pending) {
      return { images: result.images, balance: result.balance };
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay + 1000, 10_000);
  }
  return null;
}
