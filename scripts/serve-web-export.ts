import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PAGES_APP_BASE_PATH } from '../packages/shared/src/auth/redirects.ts';
import { prepareWebExport } from './prepare-web-export.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.WEB_EXPORT_PORT ?? 8081);
const basePath = PAGES_APP_BASE_PATH;
const distDir = path.join(repoRoot, 'apps', 'mobile', 'dist-web');

const types: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function exportWeb(): void {
  const env = { ...process.env };
  env.CI = '1';
  env.EXPO_NO_DOTENV = '1';
  env.EXPO_NO_TELEMETRY = '1';
  env.BROWSER = 'none';
  env.EXPO_WEB_BASE_URL = basePath;
  env.EXPO_PUBLIC_APP_ENV = 'local';
  env.EXPO_PUBLIC_E2E = '1';
  env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'replace-e2e';
  env.SENTRY_DISABLE_AUTO_UPLOAD = 'true';
  delete env.SENTRY_AUTH_TOKEN;
  delete env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
  delete env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;
  delete env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY;
  const result = spawnSync(
    'corepack pnpm --filter @renoroute/mobile exec expo export --platform web --output-dir dist-web',
    { cwd: repoRoot, env, stdio: 'inherit', shell: true },
  );
  if (result.status !== 0) {
    throw new Error('expo export --platform web failed');
  }
}

function fileFor(urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0] ?? '');
  } catch {
    return null;
  }
  if (decoded !== basePath && !decoded.startsWith(`${basePath}/`)) {
    return null;
  }
  const relative =
    decoded === basePath || decoded === `${basePath}/`
      ? 'index.html'
      : decoded.slice(basePath.length + 1);
  const root = distDir.endsWith(path.sep) ? distDir : `${distDir}${path.sep}`;
  const candidates = [
    path.resolve(distDir, relative),
    path.resolve(distDir, `${relative}.html`),
    path.resolve(distDir, relative, 'index.html'),
  ];
  for (const candidate of candidates) {
    if (candidate !== distDir && !candidate.startsWith(root)) {
      return null;
    }
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  const shell = path.join(distDir, 'index.html');
  return existsSync(shell) ? shell : null;
}

function listen(): void {
  const server = createServer((request, response) => {
    const file = fileFor(request.url ?? '/');
    if (!file) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('not found');
      return;
    }
    const type = types[path.extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'content-type': type });
    createReadStream(file).pipe(response);
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving ${distDir} at http://127.0.0.1:${port}${basePath}/`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  exportWeb();
  prepareWebExport(distDir, basePath);
  listen();
}
