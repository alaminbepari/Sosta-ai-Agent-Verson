export type DrawerGestureAxis = 'undecided' | 'drawer' | 'vertical' | 'ignore';

export const DRAWER_MAX_WIDTH_PX = 274;
export const DRAWER_VIEWPORT_RATIO = 0.7;
export const DRAWER_LOCK_THRESHOLD_PX = 10;
export const DRAWER_OPEN_DISTANCE_RATIO = 0.28;
export const DRAWER_CLOSE_DISTANCE_RATIO = 0.25;
export const DRAWER_FLICK_VELOCITY_PX_PER_MS = 0.32;
export const DRAWER_FLICK_MIN_DISTANCE_PX = 22;

/**
 * Computes the rendered mobile drawer width in CSS pixels matching `w-[70vw] max-w-[274px]`.
 */
export function getDrawerWidthPx(viewportWidth: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return DRAWER_MAX_WIDTH_PX;
  }
  return Math.max(180, Math.min(DRAWER_MAX_WIDTH_PX, Math.round(viewportWidth * DRAWER_VIEWPORT_RATIO)));
}

/**
 * Resolves whether a touch gesture should drive the left sidebar drawer,
 * yield to native vertical scrolling, or be ignored.
 */
export function resolveGestureAxis(
  dx: number,
  dy: number,
  isOpen: boolean,
  lockThreshold = DRAWER_LOCK_THRESHOLD_PX
): DrawerGestureAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  if (Math.hypot(dx, dy) < lockThreshold) {
    return 'undecided';
  }

  // Prioritize native vertical scroll unless horizontal intent is clearly dominant
  if (absY >= absX * 0.9) {
    return 'vertical';
  }

  if (!isOpen) {
    return dx > 0 ? 'drawer' : 'ignore';
  }

  return dx < 0 ? 'drawer' : 'ignore';
}

/**
 * Computes the clamped `translateX` pixel offset for the left sidebar drawer
 * in the range `[-drawerWidth, 0]`.
 */
export function computeDrawerTranslateX(
  isOpen: boolean,
  dx: number,
  drawerWidth: number
): number {
  const safeWidth = Math.max(1, drawerWidth);
  if (!isOpen) {
    const raw = -safeWidth + Math.max(0, dx);
    return Math.max(-safeWidth, Math.min(0, raw));
  }
  const raw = Math.min(0, dx);
  return Math.max(-safeWidth, Math.min(0, raw));
}

/**
 * Computes normalized open progress in `[0, 1]` from a drawer `translateX` offset.
 */
export function computeBackdropProgress(translateX: number, drawerWidth: number): number {
  const safeWidth = Math.max(1, drawerWidth);
  return Math.max(0, Math.min(1, 1 + translateX / safeWidth));
}

/**
 * Decides whether the drawer should snap open (`true`) or closed (`false`)
 * when the user lifts their finger, factoring in both drag distance and flick velocity.
 */
export function shouldDrawerEndOpen(params: {
  wasOpen: boolean;
  dx: number;
  velocityPxPerMs: number;
  drawerWidth: number;
}): boolean {
  const { wasOpen, dx, velocityPxPerMs, drawerWidth } = params;
  const safeWidth = Math.max(1, drawerWidth);

  if (!wasOpen) {
    if (
      velocityPxPerMs >= DRAWER_FLICK_VELOCITY_PX_PER_MS &&
      dx >= DRAWER_FLICK_MIN_DISTANCE_PX
    ) {
      return true;
    }
    const openThreshold = Math.min(84, safeWidth * DRAWER_OPEN_DISTANCE_RATIO);
    return dx >= openThreshold;
  }

  if (
    velocityPxPerMs <= -DRAWER_FLICK_VELOCITY_PX_PER_MS &&
    dx <= -DRAWER_FLICK_MIN_DISTANCE_PX
  ) {
    return false;
  }
  const closeThreshold = Math.min(76, safeWidth * DRAWER_CLOSE_DISTANCE_RATIO);
  return dx > -closeThreshold;
}

/**
 * Returns true when opening the mobile sidebar should immediately blur
 * the currently focused input/textarea to dismiss the soft keyboard.
 */
export function shouldDismissKeyboardForDrawerOpen(params: {
  isOpeningDrawer: boolean;
  isActiveElementEditable: boolean;
  isActiveElementInsideDrawer: boolean;
}): boolean {
  return (
    params.isOpeningDrawer &&
    params.isActiveElementEditable &&
    !params.isActiveElementInsideDrawer
  );
}

/**
 * Returns true when a focus event on an editable control (e.g. chat composer)
 * should automatically close the open mobile sidebar drawer.
 */
export function shouldCloseDrawerOnFocusIn(params: {
  drawerOpen: boolean;
  isEditableTarget: boolean;
  isTargetInsideDrawer: boolean;
}): boolean {
  return (
    params.drawerOpen &&
    params.isEditableTarget &&
    !params.isTargetInsideDrawer
  );
}

/**
 * Returns true when a mobile soft keyboard actively opens (shrinking visualViewport)
 * while the drawer is open and focus is not inside a drawer-owned input.
 * Ignores expanding/closing transitions so dismissing the keyboard to open the drawer
 * never accidentally closes the drawer mid-animation.
 */
export function shouldCloseDrawerOnKeyboardResize(params: {
  drawerOpen: boolean;
  prevViewportHeight: number;
  nextViewportHeight: number;
  layoutHeight: number;
  isFocusInsideDrawer: boolean;
}): boolean {
  const {
    drawerOpen,
    prevViewportHeight,
    nextViewportHeight,
    layoutHeight,
    isFocusInsideDrawer,
  } = params;

  if (!drawerOpen || isFocusInsideDrawer) return false;
  if (
    !Number.isFinite(prevViewportHeight) ||
    !Number.isFinite(nextViewportHeight) ||
    !Number.isFinite(layoutHeight) ||
    prevViewportHeight <= 0 ||
    nextViewportHeight <= 0 ||
    layoutHeight <= 0
  ) {
    return false;
  }

  const shrankBy = prevViewportHeight - nextViewportHeight;
  const keyboardDelta = layoutHeight - nextViewportHeight;
  return shrankBy >= 80 && keyboardDelta >= 120;
}

