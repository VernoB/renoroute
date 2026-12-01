import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PAGES_APP_BASE_PATH } from '../packages/shared/src/auth/redirects.ts';
import { injectWebBaseHref, urlsOutsideBase } from '../packages/shared/src/ci/web-export.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function prepareWebExport(distDir: string, basePath = PAGES_APP_BASE_PATH): void {
  const htmlFiles = listHtml(distDir);
  if (
    !htmlFiles.some(
      (file) => path.basename(file) === 'index.html' && path.dirname(file) === distDir,
    )
  ) {
    throw new Error(`Missing ${path.join(distDir, 'index.html')}`);
  }
  for (const file of htmlFiles) {
    const next = injectWebBaseHref(readFileSync(file, 'utf8'), basePath);
    const outside = urlsOutsideBase(next, basePath);
    if (outside.length > 0) {
      throw new Error(`${file} has URLs outside ${basePath}: ${outside.join(', ')}`);
    }
    writeFileSync(file, next);
  }
  const indexPath = path.join(distDir, 'index.html');
  writeFileSync(path.join(distDir, '404.html'), readFileSync(indexPath));
}

function listHtml(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      files.push(...listHtml(full));
    } else if (name.endsWith('.html')) {
      files.push(full);
    }
  }
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(repoRoot, process.argv[2] ?? 'apps/mobile/dist-web');
  prepareWebExport(dist, process.env.EXPO_WEB_BASE_URL?.trim() || PAGES_APP_BASE_PATH);
}
