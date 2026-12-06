import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  flowContentClassName,
  flowContentStyle,
  resultCardClassName,
  resultCardStyle,
  resultGridClassName,
  shellClassName,
  shellInnerStyle,
} from './screen-layout.ts';

test('flow and shell helpers stay mobile-identical when desktop is off', () => {
  assert.equal(flowContentClassName(false), 'gap-4 px-4 pb-8 pt-6');
  assert.equal(flowContentStyle(false), undefined);
  assert.equal(shellClassName(false), 'flex-1 bg-background');
  assert.equal(shellInnerStyle(false), undefined);
  assert.equal(resultGridClassName(false), 'gap-4');
  assert.equal(resultCardStyle(false), undefined);
  assert.match(resultCardClassName(false), /bg-surface/);
});

test('desktop helpers constrain width and open a two-column result grid', () => {
  assert.deepEqual(flowContentStyle(true), {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  });
  assert.deepEqual(shellInnerStyle(true), { width: '100%', maxWidth: 1120 });
  assert.match(resultGridClassName(true), /flex-row/);
  assert.deepEqual(resultCardStyle(true), { width: '48%', flexGrow: 0, flexShrink: 0 });
});
