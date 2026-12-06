import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  blockingAdvisories,
  UNPATCHED_HIGH_ALLOWLIST,
  type AuditReport,
} from './audit-allowlist.ts';

function report(advisories: AuditReport['advisories']): AuditReport {
  return { advisories };
}

const knownAllowed = Object.fromEntries(
  UNPATCHED_HIGH_ALLOWLIST.map((entry) => [
    entry.id,
    {
      github_advisory_id: entry.id,
      severity: 'high',
      patched_versions: entry.majorOnlyPatch ? '>=4.6.6' : '<0.0.0',
      module_name: entry.moduleName,
    },
  ]),
);

describe('blockingAdvisories', () => {
  it('accepts the known allowlisted highs and ignores moderate findings', () => {
    assert.deepEqual(
      blockingAdvisories(
        report({
          ...knownAllowed,
          moderate: {
            github_advisory_id: 'GHSA-moderate',
            severity: 'moderate',
            module_name: 'example',
          },
        }),
      ),
      [],
    );
  });

  it('rejects a new high or critical advisory', () => {
    const messages = blockingAdvisories(
      report({
        ...knownAllowed,
        new: { github_advisory_id: 'GHSA-new', severity: 'critical', module_name: 'left-pad' },
      }),
    );
    assert.equal(messages.length, 1);
    assert.match(messages[0] ?? '', /GHSA-new/);
  });

  it('keeps a major-only-patch allowlist entry until Brown upgrades', () => {
    const zod = UNPATCHED_HIGH_ALLOWLIST.find((entry) => entry.id === 'GHSA-mrhx-c7xc-m3w5');
    assert.equal(zod?.majorOnlyPatch, true);
    assert.deepEqual(
      blockingAdvisories(
        report({
          'GHSA-mrhx-c7xc-m3w5': {
            github_advisory_id: 'GHSA-mrhx-c7xc-m3w5',
            severity: 'high',
            patched_versions: '>=4.6.6',
            module_name: 'zod',
          },
        }),
      ),
      [],
    );
  });

  it('rejects a stale allowlist entry', () => {
    const messages = blockingAdvisories(report({}));
    assert.match(messages.join('\n'), /GHSA-mrhx-c7xc-m3w5/);
  });
});
