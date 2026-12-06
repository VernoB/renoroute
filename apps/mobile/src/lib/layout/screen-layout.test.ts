import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  dashboardColumnsClassName,
  dashboardColumnStyle,
  flowContentClassName,
  flowContentStyle,
  mainContentClassName,
  mainContentStyle,
  planSummaryStyle,
  planWideRowClassName,
  resultCardClassName,
  resultCardStyle,
  resultGridClassName,
  shellClassName,
  shellInnerStyle,
} from './screen-layout.ts';

test('flow and shell helpers stay mobile-identical when desktop is off', () => {
  assert.equal(flowContentClassName(false), 'gap-4 px-4 pb-8 pt-6');
  assert.equal(flowContentStyle(false), undefined);
  assert.equal(mainContentClassName(false), 'gap-4 px-4 pb-8 pt-6');
  assert.equal(mainContentStyle(false), undefined);
  assert.equal(shellClassName(false), 'flex-1 bg-background');
  assert.equal(shellInnerStyle(false), undefined);
  assert.equal(resultGridClassName(false), 'gap-4');
  assert.equal(resultCardStyle(false), undefined);
  assert.equal(dashboardColumnsClassName(false), 'gap-4');
  assert.equal(dashboardColumnStyle(false), undefined);
  assert.equal(planWideRowClassName(false), 'gap-4');
  assert.equal(planSummaryStyle(false), undefined);
  assert.match(resultCardClassName(false), /bg-surface/);
});

test('desktop helpers: flow stays 640, main opens to 960, shell is full-bleed', () => {
  assert.deepEqual(flowContentStyle(true), {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  });
  assert.deepEqual(mainContentStyle(true), {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'flex-start',
  });
  assert.equal(shellClassName(true), 'flex-1 bg-background');
  assert.deepEqual(shellInnerStyle(true), { width: '100%', maxWidth: undefined });
  assert.match(resultGridClassName(true), /flex-row/);
  assert.deepEqual(resultCardStyle(true), { width: '48%', flexGrow: 0, flexShrink: 0 });
  assert.match(dashboardColumnsClassName(true), /flex-row/);
  assert.deepEqual(dashboardColumnStyle(true), {
    width: '48%',
    flexGrow: 1,
    flexShrink: 0,
    gap: 16,
  });
  assert.match(planWideRowClassName(true), /flex-row/);
  assert.ok(planSummaryStyle(true)?.width === '34%');
});
