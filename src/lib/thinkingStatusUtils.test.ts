import test from 'node:test';
import assert from 'node:assert/strict';
import { getThinkingStageAtStep, getThinkingStages } from './thinkingStatusUtils';

test('getThinkingStages returns tailored professional stages per workspace mode', () => {
  const chatStages = getThinkingStages({ mode: 'chat', prompt: 'Hello, explain quantum entanglement' });
  assert.ok(chatStages.length >= 3);
  assert.equal(chatStages[0].label, 'Thinking...');

  const codingStages = getThinkingStages({ mode: 'coding', prompt: 'Build a rate limiter' });
  assert.ok(codingStages.some((s) => s.icon === 'coding'));
  assert.ok(codingStages.some((s) => /code/i.test(s.label)));

  const writingStages = getThinkingStages({ mode: 'writing', prompt: 'Draft a launch memo' });
  assert.ok(writingStages.some((s) => s.icon === 'writing'));

  const fileStages = getThinkingStages({ mode: 'file', prompt: 'Summarize this PDF' });
  assert.equal(fileStages[0].icon, 'reading');
});

test('getThinkingStages detects attachments, regeneration, and search intent', () => {
  const withAttach = getThinkingStages({
    mode: 'chat',
    prompt: 'What is in this screenshot?',
    hasAttachments: true,
  });
  assert.equal(withAttach[0].icon, 'reading');

  const regen = getThinkingStages({
    mode: 'chat',
    prompt: 'Try again',
    isRegenerating: true,
  });
  assert.match(regen[0].label, /rethinking/i);

  const search = getThinkingStages({
    mode: 'chat',
    prompt: 'Find the latest iPhone price comparison',
  });
  assert.equal(search[0].icon, 'searching');
  assert.match(search[0].label, /searching/i);
});

test('getThinkingStageAtStep clamps cleanly at boundaries and never throws on empty input', () => {
  const stages = getThinkingStages({ mode: 'chat', prompt: 'Hi' });
  assert.equal(getThinkingStageAtStep(stages, -1).label, stages[0].label);
  assert.equal(getThinkingStageAtStep(stages, 0).label, stages[0].label);
  assert.equal(getThinkingStageAtStep(stages, 99).label, stages[stages.length - 1].label);
  assert.equal(getThinkingStageAtStep([], 0).label, 'Thinking...');
});
