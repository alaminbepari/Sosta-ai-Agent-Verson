/**
 * Pure mobile/desktop viewport helpers for full-height ChatGPT-grade locked app shell.
 */

const MIN_VIEWPORT_HEIGHT_PX = 240;
const KEYBOARD_DELTA_THRESHOLD_PX = 120;

/**
 * Computes the reliable visible viewport height in CSS pixels.
 * Prefers `visualViewport.height` when valid (accurate when mobile soft keyboards open
 * or browser chrome expands/collapses), falling back to `innerHeight`.
 */
export function computeViewportHeightPx(
  visualHeight: number | null | undefined,
  innerHeight: number | null | undefined
): number | null {
  const validVisual =
    typeof visualHeight === 'number' &&
    Number.isFinite(visualHeight) &&
    visualHeight >= MIN_VIEWPORT_HEIGHT_PX;
  if (validVisual) {
    return Math.round(visualHeight);
  }

  const validInner =
    typeof innerHeight === 'number' &&
    Number.isFinite(innerHeight) &&
    innerHeight >= MIN_VIEWPORT_HEIGHT_PX;
  if (validInner) {
    return Math.round(innerHeight);
  }

  return null;
}

/**
 * Detects whether a mobile virtual keyboard is likely open based on the difference
 * between the layout viewport height and visual viewport height.
 */
export function isKeyboardLikelyOpen(
  visualHeight: number | null | undefined,
  layoutHeight: number | null | undefined
): boolean {
  if (
    typeof visualHeight !== 'number' ||
    typeof layoutHeight !== 'number' ||
    !Number.isFinite(visualHeight) ||
    !Number.isFinite(layoutHeight) ||
    visualHeight <= 0 ||
    layoutHeight <= 0
  ) {
    return false;
  }
  return layoutHeight - visualHeight >= KEYBOARD_DELTA_THRESHOLD_PX;
}

/**
 * Determines whether the root document (`html`/`body`) should lock outer scroll
 * to a fixed `100dvh` / `--app-height` shell (true for the chat workspace so the
 * top header & bottom composer never scroll off screen).
 */
export function shouldLockDocumentScroll(routeKey: string, isMaintenance = false): boolean {
  return routeKey === 'workspace' && !isMaintenance;
}

/**
 * Determines whether a scroll container is currently near the bottom edge.
 */
export function isNearBottomScroll(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
  thresholdPx = 48
): boolean {
  if (
    !Number.isFinite(scrollTop) ||
    !Number.isFinite(clientHeight) ||
    !Number.isFinite(scrollHeight) ||
    clientHeight <= 0
  ) {
    return true;
  }
  const distanceFromBottom = scrollHeight - (scrollTop + clientHeight);
  return distanceFromBottom <= thresholdPx;
}

/**
 * Computes the updated `scrollTop` for a chat message scroll container whenever
 * its visible height shrinks (mobile soft keyboard opens) or expands (keyboard closes).
 *
 * - When the user is at/near the bottom (`wasNearBottom = true`), pins flush to
 *   `maxScrollTop` on BOTH keyboard open AND keyboard close so the latest reply
 *   never gets pushed below the composer or double-scrolled upward after native
 *   browser scroll clamping.
 * - When the user intentionally scrolled up mid-thread (`wasNearBottom = false`),
 *   shifts `prevScrollTop` by `prevClientHeight - nextClientHeight` to anchor the
 *   bottom visible message seamlessly across keyboard open/close.
 */
export function computeScrollTopOnContainerResize(params: {
  prevScrollTop: number;
  prevClientHeight: number;
  nextClientHeight: number;
  nextScrollHeight: number;
  wasNearBottom?: boolean;
}): number {
  const {
    prevScrollTop,
    prevClientHeight,
    nextClientHeight,
    nextScrollHeight,
    wasNearBottom = false,
  } = params;

  if (
    !Number.isFinite(prevScrollTop) ||
    !Number.isFinite(prevClientHeight) ||
    !Number.isFinite(nextClientHeight) ||
    !Number.isFinite(nextScrollHeight) ||
    prevClientHeight <= 0 ||
    nextClientHeight <= 0
  ) {
    return Math.max(0, Number.isFinite(prevScrollTop) ? prevScrollTop : 0);
  }

  const maxScrollTop = Math.max(0, nextScrollHeight - nextClientHeight);
  const deltaHeight = prevClientHeight - nextClientHeight;

  if (deltaHeight === 0) {
    return Math.max(0, Math.min(maxScrollTop, prevScrollTop));
  }

  if (wasNearBottom) {
    return maxScrollTop;
  }

  const target = prevScrollTop + deltaHeight;
  return Math.max(0, Math.min(maxScrollTop, Math.round(target)));
}

/**
 * Decides whether a container-resize scroll adjustment should use a smooth
 * ease-out cubic rAF animation (discrete keyboard jump) versus synchronous
 * frame-locked tracking (incremental frame-by-frame OS keyboard animation).
 */
export function shouldSmoothAnimateResize(params: {
  deltaHeight: number;
  scrollDiff: number;
  prefersReducedMotion?: boolean;
}): boolean {
  const { deltaHeight, scrollDiff, prefersReducedMotion = false } = params;
  if (prefersReducedMotion) return false;
  if (!Number.isFinite(deltaHeight) || !Number.isFinite(scrollDiff)) return false;
  return Math.abs(deltaHeight) >= 48 && Math.abs(scrollDiff) >= 8;
}

/**
 * Determines whether the chat list should auto-scroll when messages or streaming
 * tokens arrive. Always scrolls on a newly sent user message, and follows token
 * streaming ONLY when the user has not scrolled up to read earlier messages.
 */
export function shouldAutoScrollOnStreamUpdate(params: {
  wasNearBottom: boolean;
  isNewUserMessage: boolean;
}): boolean {
  return params.isNewUserMessage || params.wasNearBottom;
}

/**
 * Updates the chat auto-scroll pinned state when a `scroll` event fires.
 *
 * - Programmatic scrolls (e.g., smooth-scroll to a newly sent message or streaming follow)
 *   never unpin auto-scroll.
 * - Reaching within `thresholdPx` of the bottom always re-pins auto-scroll.
 * - Unpinning ONLY happens when the user actively scrolls upward (`scrollTop < prevScrollTop - 4`)
 *   away from the bottom—NOT when new messages or streaming tokens expand `scrollHeight`
 *   before the scroll offset catches up.
 */
export function computeAutoScrollStateAfterScroll(params: {
  scrollTop: number;
  prevScrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  isProgrammaticScroll: boolean;
  wasAutoScrollPinned: boolean;
  thresholdPx?: number;
}): boolean {
  const {
    scrollTop,
    prevScrollTop,
    clientHeight,
    scrollHeight,
    isProgrammaticScroll,
    wasAutoScrollPinned,
    thresholdPx = 80,
  } = params;

  if (isProgrammaticScroll) {
    return wasAutoScrollPinned;
  }

  if (isNearBottomScroll(scrollTop, clientHeight, scrollHeight, thresholdPx)) {
    return true;
  }

  const scrolledUpward = scrollTop < prevScrollTop - 4;
  if (scrolledUpward) {
    return false;
  }

  return wasAutoScrollPinned;
}


