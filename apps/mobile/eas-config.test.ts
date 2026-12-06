import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

type EasConfig = {
  cli?: { appVersionSource?: string };
  build: Record<
    string,
    {
      autoIncrement?: boolean;
      environment?: string;
      channel?: string;
      android?: { buildType?: string };
    }
  >;
  submit?: { production?: { android?: { track?: string; serviceAccountKeyPath?: string } } };
};

test('EAS profiles cover development, preview, and production without secrets', () => {
  const raw = readFileSync(new URL('./eas.json', import.meta.url), 'utf8');
  const config = JSON.parse(raw) as EasConfig;
  assert.deepEqual(Object.keys(config.build).sort(), ['development', 'preview', 'production']);
  assert.equal(config.build.development?.environment, 'development');
  assert.equal(config.build.preview?.environment, 'preview');
  assert.equal(config.build.production?.environment, 'production');
  assert.equal(config.build.preview?.channel, 'preview');
  assert.equal(config.cli?.appVersionSource, 'remote');
  assert.equal(config.build.production?.autoIncrement, true);
  assert.equal(config.build.production?.android?.buildType, 'app-bundle');
  assert.equal(config.submit?.production?.android?.track, 'internal');
  assert.equal(config.submit?.production?.android?.serviceAccountKeyPath, undefined);
  assert.doesNotMatch(raw, /serviceAccountKeyPath|google-services\.json/);
  assert.doesNotMatch(raw, /sk_|phc_|whsec_|eyJ/);
});
