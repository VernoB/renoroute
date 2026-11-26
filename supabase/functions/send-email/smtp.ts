export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  sender: string;
};

export type SmtpSocket = {
  readLine: () => Promise<string>;
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
  startTls: () => Promise<void>;
};

export function smtpConfigFromEnv(env: {
  SMTP_HOST?: string;
  SMTP_PORT?: string;
  SMTP_USER?: string;
  SMTP_PASS?: string;
  SMTP_SENDER?: string;
}): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim() ?? '';
  const port = Number(env.SMTP_PORT);
  const user = env.SMTP_USER?.trim() ?? '';
  const pass = env.SMTP_PASS ?? '';
  const sender = env.SMTP_SENDER?.trim() ?? '';
  if (
    host.length === 0 ||
    host.includes('replace') ||
    !Number.isInteger(port) ||
    port <= 0 ||
    user.length === 0 ||
    user.includes('replace') ||
    pass.length === 0 ||
    pass.includes('replace') ||
    !sender.includes('@') ||
    sender.includes('replace')
  ) {
    return null;
  }
  return { host, port, user, pass, sender };
}

function encodeHeader(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function encodeBody(html: string): string {
  const bytes = new TextEncoder().encode(html);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  const encoded = btoa(binary);
  const lines: string[] = [];
  for (let index = 0; index < encoded.length; index += 76) {
    const line = encoded.slice(index, index + 76);
    lines.push(line.startsWith('.') ? `.${line}` : line);
  }
  return lines.join('\r\n');
}

async function readReply(socket: SmtpSocket, code: string): Promise<string[]> {
  const lines = [await socket.readLine()];
  while ((lines[lines.length - 1]?.length ?? 0) >= 4 && lines[lines.length - 1]?.[3] === '-') {
    lines.push(await socket.readLine());
  }
  const last = lines[lines.length - 1] ?? '';
  if (!last.startsWith(code)) {
    throw new Error(`smtp_${code}`);
  }
  return lines;
}

async function command(socket: SmtpSocket, line: string, code: string): Promise<string[]> {
  await socket.write(`${line}\r\n`);
  return readReply(socket, code);
}

export async function sendSmtp(
  socket: SmtpSocket,
  config: SmtpConfig,
  message: { to: string; subject: string; html: string },
): Promise<void> {
  await readReply(socket, '220');
  const greeting = await command(socket, 'EHLO renoroute', '250');
  if (greeting.some((line) => line.toUpperCase().includes('STARTTLS'))) {
    await command(socket, 'STARTTLS', '220');
    await socket.startTls();
    await command(socket, 'EHLO renoroute', '250');
  }
  await command(socket, 'AUTH LOGIN', '334');
  await command(socket, btoa(config.user), '334');
  await command(socket, btoa(config.pass), '235');
  await command(socket, `MAIL FROM:<${config.sender}>`, '250');
  await command(socket, `RCPT TO:<${message.to}>`, '250');
  await command(socket, 'DATA', '354');
  const data = [
    `From: ${config.sender}`,
    `To: ${message.to}`,
    `Subject: ${encodeHeader(message.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encodeBody(message.html),
    '.',
  ].join('\r\n');
  await socket.write(`${data}\r\n`);
  await readReply(socket, '250');
  await socket.write('QUIT\r\n');
  await socket.close();
}
