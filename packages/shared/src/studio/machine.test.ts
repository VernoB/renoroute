import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  advanceToQuestions,
  chooseRoom,
  initialStudioMachine,
  setImageCount,
  showResults,
  skipQuestions,
} from './machine.ts';

test('studio moves room, describe, questions, then results', () => {
  const start = initialStudioMachine();
  assert.equal(chooseRoom(start, 'kitchen', []).phase, 'room');
  const described = chooseRoom(start, 'kitchen', ['p1', 'p2', 'p3', 'p4']);
  assert.equal(described.photoIds.length, 3);
  assert.equal(advanceToQuestions({ ...described, brief: '' }).phase, 'describe');
  const questions = advanceToQuestions({ ...described, brief: 'brighter cabinets' });
  assert.equal(questions.phase, 'questions');
  assert.equal(skipQuestions(questions).phase, 'results');
  assert.equal(showResults(questions).phase, 'results');
});

test('image count stays between 1 and 3 and defaults to 2', () => {
  const start = initialStudioMachine();
  assert.equal(start.imageCount, 2);
  assert.equal(setImageCount(start, 9).imageCount, 3);
  assert.equal(setImageCount(start, 0).imageCount, 1);
});
