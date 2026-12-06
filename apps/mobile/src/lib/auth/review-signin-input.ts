/** Parse EXPO_PUBLIC_REVIEW_EMAILS (comma-separated). Empty / unset → no review unlock. */
export function parseReviewEmails(raw: string | null | undefined): readonly string[] {
  if (!raw?.trim()) {
    return [];
  }
  return raw
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
}

export function isReviewEmail(email: string, allowlist: readonly string[]): boolean {
  if (allowlist.length === 0) {
    return false;
  }
  const normalized = email.trim().toLowerCase();
  return normalized.length > 0 && allowlist.includes(normalized);
}
