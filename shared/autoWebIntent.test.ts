import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAutoWebResearch } from './autoWebIntent';

test('detectAutoWebResearch enables web research for direct URLs and explicit web lookup phrases', () => {
  assert.equal(detectAutoWebResearch('Summarize https://example.com/docs/getting-started'), true);
  assert.equal(detectAutoWebResearch('Search the web for TypeScript 5.8 release notes'), true);
  assert.equal(detectAutoWebResearch('What is the latest news about Gemini API?'), true);
  assert.equal(detectAutoWebResearch('ajker khobor bolo please'), true);
  assert.equal(detectAutoWebResearch('আজকের খবর দেখাও'), true);
});

test('detectAutoWebResearch keeps casual chat and general explanations off auto web research', () => {
  assert.equal(detectAutoWebResearch('hi'), false);
  assert.equal(detectAutoWebResearch('Explain how React hooks work in 5 points'), false);
  assert.equal(detectAutoWebResearch('Build a responsive Pomodoro timer in React'), false);
});
