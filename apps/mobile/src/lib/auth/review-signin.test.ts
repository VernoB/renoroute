import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isReviewEmail, parseReviewEmails } from './review-signin-input.ts';

test('parseReviewEmails trims, lowercases, and drops empties', () => {
  assert.deepEqual(parseReviewEmails(undefined), []);
  assert.deepEqual(parseReviewEmails(''), []);
  assert.deepEqual(parseReviewEmails('  '), []);
  assert.deepEqual(parseReviewEmails('play-review@renoroute.app'), ['play-review@renoroute.app']);
  assert.deepEqual(parseReviewEmails('A@B.ca, c@d.ca ,'), ['a@b.ca', 'c@d.ca']);
});

test('isReviewEmail matches the allowlist case-insensitively', () => {
  const allowlist = parseReviewEmails('play-review@renoroute.app');
  assert.equal(isReviewEmail('play-review@renoroute.app', allowlist), true);
  assert.equal(isReviewEmail(' Play-Review@RenoRoute.app ', allowlist), true);
  assert.equal(isReviewEmail('someone@renoroute.app', allowlist), false);
  assert.equal(isReviewEmail('play-review@renoroute.app', []), false);
});
