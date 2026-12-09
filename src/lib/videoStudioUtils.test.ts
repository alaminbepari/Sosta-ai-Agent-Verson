import assert from 'node:assert/strict';
import test from 'node:test';
import {
  composeVideoPrompt,
  computeFloatingPopoverPosition,
  formatElapsedTimer,
  getImageRenderStage,
  getVideoRenderStage,
  normalizeVideoDurationForFrames,
} from './videoStudioUtils';

test('normalizeVideoDurationForFrames clamps 15s to 10s when both start and end frames exist', () => {
  assert.deepEqual(normalizeVideoDurationForFrames('15s', true, true), {
    duration: '10s',
    clamped: true,
  });
  assert.deepEqual(normalizeVideoDurationForFrames('15s', true, false), {
    duration: '15s',
    clamped: false,
  });
  assert.deepEqual(normalizeVideoDurationForFrames('8s', true, true), {
    duration: '8s',
    clamped: false,
  });
});

test('composeVideoPrompt enriches base prompt with style, camera, motion, keyframes, and negative prompt', () => {
  const composed = composeVideoPrompt({
    basePrompt: 'A neon-lit street in Dhaka during monsoon rain',
    styleId: 'cinematic',
    cameraId: 'drone-pan',
    motionIntensity: 'dynamic',
    negativePrompt: 'blur, watermark, text',
    hasStartFrame: true,
    hasEndFrame: true,
  });

  assert.match(composed, /Dhaka during monsoon rain/);
  assert.match(composed, /Transition seamlessly from the provided starting frame to the ending frame/);
  assert.match(composed, /Visual style: cinematic film look/);
  assert.match(composed, /Camera movement: smooth aerial drone sweeping pan shot/);
  assert.match(composed, /Motion pace: energetic, expressive, dynamic movement/);
  assert.match(composed, /Avoid: blur, watermark, text\./);
});

test('composeVideoPrompt avoids duplicating already mentioned style or normal motion', () => {
  const composed = composeVideoPrompt({
    basePrompt: 'Cinematic wide shot of a sailboat at dusk',
    styleId: 'cinematic',
    motionIntensity: 'normal',
  });
  assert.equal(composed, 'Cinematic wide shot of a sailboat at dusk');
});

test('formatElapsedTimer formats seconds as MM:SS safely', () => {
  assert.equal(formatElapsedTimer(0), '00:00');
  assert.equal(formatElapsedTimer(9), '00:09');
  assert.equal(formatElapsedTimer(65), '01:05');
  assert.equal(formatElapsedTimer(-4), '00:00');
});

test('render stages advance monotonically and stay bounded below 100%', () => {
  const v0 = getVideoRenderStage(0, false);
  const v10 = getVideoRenderStage(10, false);
  const v25 = getVideoRenderStage(25, false);
  const v90 = getVideoRenderStage(90, false);
  assert.ok(v0.progressPct < v10.progressPct);
  assert.ok(v10.progressPct < v25.progressPct);
  assert.ok(v25.progressPct < v90.progressPct);
  assert.ok(v90.progressPct <= 95);

  const i0 = getImageRenderStage(0, true);
  const i10 = getImageRenderStage(10, true);
  assert.match(i0.label, /reference image/i);
  assert.ok(i10.progressPct > i0.progressPct && i10.progressPct <= 95);
});

test('computeFloatingPopoverPosition clamps within mobile viewport and flips upward near bottom', () => {
  const rightEdge = computeFloatingPopoverPosition({
    triggerRect: { top: 60, bottom: 96, left: 310, right: 382, width: 72 },
    menuWidth: 220,
    menuMaxHeight: 240,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.ok(rightEdge.left >= 10);
  assert.ok(rightEdge.left + rightEdge.width <= 380);
  assert.equal(rightEdge.openUpward, false);

  const bottomEdge = computeFloatingPopoverPosition({
    triggerRect: { top: 760, bottom: 800, left: 20, right: 200, width: 180 },
    menuWidth: 200,
    menuMaxHeight: 220,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(bottomEdge.openUpward, true);
  assert.ok(bottomEdge.top < 760);
});
