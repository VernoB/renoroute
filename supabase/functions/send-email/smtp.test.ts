import { sendSmtp, smtpConfigFromEnv, type SmtpSocket } from './smtp.ts';

function assertEqual<T>(actual: T, expected: T): void {
  if (actual !== expected) {
    throw new Error('not equal');
  }
}

class ScriptedSocket implements SmtpSocket {
  written: string[] = [];
  tls = false;
  constructor(private readonly lines: string[]) {}
  readLine(): Promise<string> {
    return Promise.resolve(this.lines.shift() ?? '');
  }
  write(data: string): Promise<void> {
    this.written.push(data);
    return Promise.resolve();
  }
  close(): Promise<void> {
    return Promise.resolve();
  }
  startTls(): Promise<void> {
    this.tls = true;
    return Promise.resolve();
  }
}

Deno.test('smtp settings are ignored until Brown replaces the placeholders', () => {
  assertEqual(
    smtpConfigFromEnv({
      SMTP_HOST: 'replace-with-smtp-host',
      SMTP_PORT: '587',
      SMTP_USER: 'replace-with-smtp-user',
      SMTP_PASS: 'replace-with-smtp-password',
      SMTP_SENDER: 'replace-with-sender-address',
    }),
    null,
  );
  assertEqual(
    smtpConfigFromEnv({
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'apikey',
      SMTP_PASS: 'secret-value',
      SMTP_SENDER: 'noreply@example.com',
    })?.host,
    'smtp.example.com',
  );
});

Deno.test('smtp sends the HTML body and upgrades when STARTTLS is offered', async () => {
  const socket = new ScriptedSocket([
    '220 ready',
    '250-renoroute',
    '250-STARTTLS',
    '250 OK',
    '220 tls',
    '250 OK',
    '334 user',
    '334 pass',
    '235 ok',
    '250 ok',
    '250 ok',
    '354 go',
    '250 queued',
  ]);
  await sendSmtp(
    socket,
    {
      host: 'smtp.example.com',
      port: 587,
      user: 'apikey',
      pass: 'secret-value',
      sender: 'noreply@example.com',
    },
    { to: 'ada@example.com', subject: 'Votre code', html: '<p>305805</p>' },
  );
  assertEqual(socket.tls, true);
  assertEqual(socket.written.some((line) => line.startsWith('AUTH LOGIN')), true);
  assertEqual(socket.written.some((line) => line.includes('ada@example.com')), true);
  assertEqual(
    socket.written.some((line) => line.includes('Content-Type: text/html')),
    true,
  );
});
