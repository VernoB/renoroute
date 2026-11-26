const mailBase = 'http://127.0.0.1:54324';

export async function readMailboxOtp(email: string): Promise<string> {
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const code = (await readMailpit(email)) ?? (await readInbucket(email));
    if (code) {
      return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('otp email was not in the local mailbox');
}

async function readMailpit(email: string): Promise<string | null> {
  const listed = await fetch(`${mailBase}/api/v1/messages`).catch(() => null);
  if (!listed?.ok) {
    return null;
  }
  const body = (await listed.json()) as {
    messages?: Array<{ ID?: string; To?: Array<{ Address?: string }> }>;
  };
  const message = (body.messages ?? []).find((item) =>
    (item.To ?? []).some((to) => to.Address?.toLowerCase() === email.toLowerCase()),
  );
  if (!message?.ID) {
    return null;
  }
  const detail = await fetch(`${mailBase}/api/v1/message/${message.ID}`);
  if (!detail.ok) {
    return null;
  }
  const payload = (await detail.json()) as { Text?: string; HTML?: string };
  return otpFrom(`${payload.Text ?? ''}\n${payload.HTML ?? ''}`);
}

async function readInbucket(email: string): Promise<string | null> {
  const local = email.split('@')[0] ?? '';
  const listed = await fetch(`${mailBase}/api/v1/mailbox/${encodeURIComponent(local)}`).catch(
    () => null,
  );
  if (!listed?.ok) {
    return null;
  }
  const messages = (await listed.json()) as Array<{ id?: string }>;
  const id = messages[0]?.id;
  if (!id) {
    return null;
  }
  const detail = await fetch(
    `${mailBase}/api/v1/mailbox/${encodeURIComponent(local)}/${encodeURIComponent(id)}`,
  );
  if (!detail.ok) {
    return null;
  }
  const payload = (await detail.json()) as { body?: { text?: string; html?: string } };
  return otpFrom(`${payload.body?.text ?? ''}\n${payload.body?.html ?? ''}`);
}

function otpFrom(body: string): string | null {
  const match = /\b(\d{6})\b/.exec(body);
  return match?.[1] ?? null;
}
