export type AuditAdvisory = {
  github_advisory_id?: string;
  severity?: string;
  patched_versions?: string;
  module_name?: string;
};

export type AuditReport = {
  advisories?: Record<string, AuditAdvisory>;
};

export type AllowlistEntry = {
  id: string;
  moduleName: string;
  reason: string;
  /**
   * When true, a published patch that lives only on the next major line does not
   * fail CI. Remove the entry once Brown approves that major upgrade.
   */
  majorOnlyPatch?: boolean;
};

/**
 * High/critical advisories we temporarily accept.
 * Prefer upgrades/overrides. Remove an entry when the lockfile is fixed.
 */
export const UNPATCHED_HIGH_ALLOWLIST: readonly AllowlistEntry[] = [
  {
    id: 'GHSA-mrhx-c7xc-m3w5',
    moduleName: 'zod',
    reason:
      'Only fixed in zod >=4.6.6 (major). Staying on 3.25.x until Brown approves Zod 4. Advisory text targets Zod 4 $ZodArray.',
    majorOnlyPatch: true,
  },
];

const allowedById = new Map<string, AllowlistEntry>(
  UNPATCHED_HIGH_ALLOWLIST.map((entry) => [entry.id, entry]),
);

/**
 * High and critical advisories fail CI.
 * An allowlisted advisory fails too once a same-line patch exists, or once it disappears.
 */
export function blockingAdvisories(report: AuditReport): string[] {
  const messages: string[] = [];
  const seen = new Set<string>();

  for (const advisory of Object.values(report.advisories ?? {})) {
    if (advisory.severity !== 'high' && advisory.severity !== 'critical') {
      continue;
    }
    const id = advisory.github_advisory_id ?? 'unknown';
    seen.add(id);
    const allowed = allowedById.get(id);
    if (!allowed) {
      messages.push(
        `${advisory.severity} ${id} (${advisory.module_name ?? 'unknown'}) is not allowlisted`,
      );
      continue;
    }
    const patched = advisory.patched_versions ?? '';
    if (patched !== '<0.0.0' && !allowed.majorOnlyPatch) {
      messages.push(
        `${id} now has a patched version (${patched || 'unknown'}). Remove the allowlist entry and upgrade.`,
      );
    }
  }

  for (const entry of UNPATCHED_HIGH_ALLOWLIST) {
    if (!seen.has(entry.id)) {
      messages.push(
        `${entry.id} is allowlisted but no longer reported. Remove the allowlist entry.`,
      );
    }
  }

  return messages;
}
