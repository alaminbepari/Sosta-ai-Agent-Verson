import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAutoScrollStateAfterScroll,
  computeScrollTopOnContainerResize,
  computeViewportHeightPx,
  isKeyboardLikelyOpen,
  isNearBottomScroll,
  shouldLockDocumentScroll,
  shouldSmoothAnimateResize,
} from './viewportUtils';

test('computeViewportHeightPx prefers valid visualViewport height and rounds cleanly', () => {
  assert.equal(computeViewportHeightPx(742.6, 844), 743);
  assert.equal(computeViewportHeightPx(460.2, 844), 460);
});

test('computeViewportHeightPx falls back to innerHeight when visualViewport is unavailable or invalid', () => {
  assert.equal(computeViewportHeightPx(undefined, 800), 800);
  assert.equal(computeViewportHeightPx(null, 844.4), 844);
  assert.equal(computeViewportHeightPx(100, 780), 780);
  assert.equal(computeViewportHeightPx(Number.NaN, 900), 900);
  assert.equal(computeViewportHeightPx(0, 0), null);
});

test('isKeyboardLikelyOpen detects significant height shrink on mobile soft keyboard open', () => {
  assert.equal(isKeyboardLikelyOpen(460, 800), true);
  assert.equal(isKeyboardLikelyOpen(680, 800), true);
  assert.equal(isKeyboardLikelyOpen(740, 800), false);
  assert.equal(isKeyboardLikelyOpen(800, 800), false);
  assert.equal(isKeyboardLikelyOpen(null, 800), false);
});

test('shouldLockDocumentScroll locks main workspace shell and unlocks standalone pages', () => {
  assert.equal(shouldLockDocumentScroll('workspace', false), true);
  assert.equal(shouldLockDocumentScroll('workspace', true), false);
  assert.equal(shouldLockDocumentScroll('admin-dashboard', false), false);
  assert.equal(shouldLockDocumentScroll('legal-privacy', false), false);
  assert.equal(shouldLockDocumentScroll('admin-gate', false), false);
});

test('isNearBottomScroll detects bottom proximity accurately', () => {
  assert.equal(isNearBottomScroll(750, 650, 1400), true);
  assert.equal(isNearBottomScroll(720, 650, 1400), true);
  assert.equal(isNearBottomScroll(600, 650, 1400), false);
  assert.equal(isNearBottomScroll(0, 700, 500), true);
});

test('computeScrollTopOnContainerResize pins long chat to bottom on BOTH keyboard open and close without double-subtraction', () => {
  // Long conversation (scrollHeight 1400px), full clientHeight 650px -> bottom is scrollTop 750.
  // Keyboard opens (650 -> 320): pins flush to 1080.
  const longOpen = computeScrollTopOnContainerResize({
    prevScrollTop: 750,
    prevClientHeight: 650,
    nextClientHeight: 320,
    nextScrollHeight: 1400,
    wasNearBottom: true,
  });
  assert.equal(longOpen, 1080);

  // Keyboard closes (320 -> 650): even if browser already clamped el.scrollTop to 750 before
  // ResizeObserver ran, wasNearBottom=true MUST pin to 750 (NOT double-subtract to 420!).
  const longCloseAfterBrowserClamp = computeScrollTopOnContainerResize({
    prevScrollTop: 750,
    prevClientHeight: 320,
    nextClientHeight: 650,
    nextScrollHeight: 1400,
    wasNearBottom: true,
  });
  assert.equal(longCloseAfterBrowserClamp, 750);

  // Incremental Android keyboard close frames (320 -> 380 -> 480 -> 650) stay pinned at bottom every frame
  let h = 320;
  let scrollTop = 1080;
  for (const nextH of [380, 480, 580, 650]) {
    scrollTop = computeScrollTopOnContainerResize({
      prevScrollTop: Math.min(scrollTop, 1400 - nextH), // simulates native browser clamping
      prevClientHeight: h,
      nextClientHeight: nextH,
      nextScrollHeight: 1400,
      wasNearBottom: true,
    });
    assert.equal(scrollTop, 1400 - nextH);
    h = nextH;
  }
  assert.equal(scrollTop, 750);
});

test('computeScrollTopOnContainerResize keeps medium/short chats clean and preserves mid-thread reading position', () => {
  // Medium conversation (content 640px fits full screen 700px -> scrollTop 0).
  const onOpen = computeScrollTopOnContainerResize({
    prevScrollTop: 0,
    prevClientHeight: 700,
    nextClientHeight: 360,
    nextScrollHeight: 640,
    wasNearBottom: true,
  });
  assert.equal(onOpen, 280);

  const onClose = computeScrollTopOnContainerResize({
    prevScrollTop: onOpen,
    prevClientHeight: 360,
    nextClientHeight: 700,
    nextScrollHeight: 700,
    wasNearBottom: true,
  });
  assert.equal(onClose, 0);

  // Long conversation scrolled mid-way (scrollTop 200 of 1400):
  const midOpen = computeScrollTopOnContainerResize({
    prevScrollTop: 200,
    prevClientHeight: 700,
    nextClientHeight: 360,
    nextScrollHeight: 1400,
    wasNearBottom: false,
  });
  assert.equal(midOpen, 540);
  const midClose = computeScrollTopOnContainerResize({
    prevScrollTop: midOpen,
    prevClientHeight: 360,
    nextClientHeight: 700,
    nextScrollHeight: 1400,
    wasNearBottom: false,
  });
  assert.equal(midClose, 200);

  // Short conversation fitting even above keyboard stays at 0
  assert.equal(
    computeScrollTopOnContainerResize({
      prevScrollTop: 0,
      prevClientHeight: 700,
      nextClientHeight: 360,
      nextScrollHeight: 360,
      wasNearBottom: true,
    }),
    0
  );
});

test('shouldSmoothAnimateResize animates discrete keyboard jumps and frame-locks incremental resizes', () => {
  assert.equal(shouldSmoothAnimateResize({ deltaHeight: 320, scrollDiff: 320 }), true);
  assert.equal(shouldSmoothAnimateResize({ deltaHeight: -320, scrollDiff: -180 }), true);
  assert.equal(shouldSmoothAnimateResize({ deltaHeight: 24, scrollDiff: 24 }), false);
  assert.equal(shouldSmoothAnimateResize({ deltaHeight: 320, scrollDiff: 2 }), false);
  assert.equal(
    shouldSmoothAnimateResize({ deltaHeight: 320, scrollDiff: 320, prefersReducedMotion: true }),
    false
  );
});

test('computeAutoScrollStateAfterScroll stays pinned during programmatic scroll and content growth, and unpins only when user scrolls upward', () => {
  // 1. Programmatic smooth scroll mid-flight (still 180px above bottom) MUST stay pinned
  assert.equal(
    computeAutoScrollStateAfterScroll({
      scrollTop: 520,
      prevScrollTop: 500,
      clientHeight: 650,
      scrollHeight: 1350,
      isProgrammaticScroll: true,
      wasAutoScrollPinned: true,
    }),
    true
  );

  // 2. New message / streaming tokens expand scrollHeight while scrollTop didn't move up -> stay pinned!
  assert.equal(
    computeAutoScrollStateAfterScroll({
      scrollTop: 750,
      prevScrollTop: 750,
      clientHeight: 650,
      scrollHeight: 1580,
      isProgrammaticScroll: false,
      wasAutoScrollPinned: true,
    }),
    true
  );

  // 3. User actively scrolls upward away from bottom -> unpin auto-scroll
  assert.equal(
    computeAutoScrollStateAfterScroll({
      scrollTop: 620,
      prevScrollTop: 750,
      clientHeight: 650,
      scrollHeight: 1580,
      isProgrammaticScroll: false,
      wasAutoScrollPinned: true,
    }),
    false
  );

  // 4. User scrolls back down near bottom -> re-pin auto-scroll
  assert.equal(
    computeAutoScrollStateAfterScroll({
      scrollTop: 890,
      prevScrollTop: 620,
      clientHeight: 650,
      scrollHeight: 1580,
      isProgrammaticScroll: false,
      wasAutoScrollPinned: false,
    }),
    true
  );
});
