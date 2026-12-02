export type CreditPollResult = 'credited' | 'pending';

export async function pollCreditBalance(
  load: () => Promise<number | null>,
  target: number,
  options: { intervalMs?: number; timeoutMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<CreditPollResult> {
  const intervalMs = options.intervalMs ?? 1000;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const started = Date.now();
  while (Date.now() - started <= timeoutMs) {
    const balance = await load();
    if (balance !== null && balance >= target) {
      return 'credited';
    }
    if (Date.now() - started + intervalMs > timeoutMs) {
      break;
    }
    await sleep(intervalMs);
  }
  return 'pending';
}
