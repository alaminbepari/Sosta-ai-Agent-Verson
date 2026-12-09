import test from 'node:test';
import assert from 'node:assert/strict';
import { detectUnifiedChatIntent } from './unifiedChatIntent';

test('detectUnifiedChatIntent routes coding prompts in default chat mode automatically', () => {
  const r1 = detectUnifiedChatIntent({
    prompt: 'Build a sleek interactive expense tracker app in Next.js',
    mode: 'chat',
  });
  assert.equal(r1.kind, 'coding');

  const r2 = detectUnifiedChatIntent({
    prompt: 'amk ekta calculator website banau',
    mode: 'chat',
  });
  assert.equal(r2.kind, 'coding');

  const r3 = detectUnifiedChatIntent({
    prompt: 'Make a video player app in React with playlist controls',
    mode: 'chat',
  });
  assert.equal(r3.kind, 'coding');
});

test('detectUnifiedChatIntent routes image and video prompts with aspect ratio & duration', () => {
  const img = detectUnifiedChatIntent({
    prompt: 'Create a futuristic Dhaka skyline 16:9 wallpaper illustration',
    mode: 'chat',
  });
  assert.equal(img.kind, 'image');
  assert.equal(img.imageAspectRatio, '16:9');

  const imgBn = detectUnifiedChatIntent({
    prompt: 'একটা সুন্দর লোগো বানিয়ে দাও',
    mode: 'chat',
  });
  assert.equal(imgBn.kind, 'image');

  const vid = detectUnifiedChatIntent({
    prompt: 'Generate a 10s vertical 9:16 video of ocean waves at sunset',
    mode: 'chat',
  });
  assert.equal(vid.kind, 'video');
  assert.equal(vid.videoAspectRatio, '9:16');
  assert.equal(vid.videoDuration, '10s');
});

test('detectUnifiedChatIntent avoids false positives on factual questions and honors overrides & follow-ups', () => {
  const q = detectUnifiedChatIntent({
    prompt: 'What is a video codec and how does image compression work?',
    mode: 'chat',
  });
  assert.equal(q.kind, 'chat');

  const override = detectUnifiedChatIntent({
    prompt: 'Golden cybernetic tiger',
    mode: 'chat',
    capabilityOverride: 'image',
  });
  assert.equal(override.kind, 'image');

  const followUp = detectUnifiedChatIntent({
    prompt: 'Make the header dark mode and fix the mobile padding',
    mode: 'chat',
    hasExistingCodingArtifacts: true,
  });
  assert.equal(followUp.kind, 'coding');
});
