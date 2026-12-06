import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackdropProgress,
  computeDrawerTranslateX,
  getDrawerWidthPx,
  resolveGestureAxis,
  shouldCloseDrawerOnFocusIn,
  shouldCloseDrawerOnKeyboardResize,
  shouldDismissKeyboardForDrawerOpen,
  shouldDrawerEndOpen,
} from './drawerGestureUtils';

test('getDrawerWidthPx respects 274px cap and 70vw mobile constraint', () => {
  assert.equal(getDrawerWidthPx(390), Math.round(390 * 0.7));
  assert.equal(getDrawerWidthPx(360), Math.round(360 * 0.7));
  assert.equal(getDrawerWidthPx(320), Math.round(320 * 0.7));
  assert.equal(getDrawerWidthPx(430), 274);
});

test('resolveGestureAxis distinguishes horizontal drawer swipes from vertical scroll and opposite-direction swipes', () => {
  // Small movement stays undecided
  assert.equal(resolveGestureAxis(4, 3, false), 'undecided');

  // Vertical scrolling is never hijacked
  assert.equal(resolveGestureAxis(8, 24, false), 'vertical');
  assert.equal(resolveGestureAxis(-10, -25, true), 'vertical');
  assert.equal(resolveGestureAxis(14, 14, false), 'vertical');

  // Closed drawer responds only to rightward swipes
  assert.equal(resolveGestureAxis(22, 4, false), 'drawer');
  assert.equal(resolveGestureAxis(-22, 4, false), 'ignore');

  // Open drawer responds only to leftward swipes
  assert.equal(resolveGestureAxis(-24, 5, true), 'drawer');
  assert.equal(resolveGestureAxis(24, 5, true), 'ignore');
});

test('computeDrawerTranslateX and computeBackdropProgress track finger movement cleanly within bounds', () => {
  const width = 290;

  // Opening from closed
  assert.equal(computeDrawerTranslateX(false, 0, width), -290);
  assert.equal(computeDrawerTranslateX(false, 145, width), -145);
  assert.equal(computeDrawerTranslateX(false, 350, width), 0);
  assert.equal(computeDrawerTranslateX(false, -30, width), -290);

  // Closing from open
  assert.equal(computeDrawerTranslateX(true, 0, width), 0);
  assert.equal(computeDrawerTranslateX(true, -145, width), -145);
  assert.equal(computeDrawerTranslateX(true, -400, width), -290);
  assert.equal(computeDrawerTranslateX(true, 40, width), 0);

  // Backdrop opacity progress
  assert.equal(computeBackdropProgress(-290, width), 0);
  assert.equal(computeBackdropProgress(-145, width), 0.5);
  assert.equal(computeBackdropProgress(0, width), 1);
});

test('shouldDrawerEndOpen honors both drag distance threshold and quick flick velocity', () => {
  const width = 290;

  // Opening: slow short drag snaps back closed; past threshold or quick flick opens
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: false, dx: 40, velocityPxPerMs: 0.08, drawerWidth: width }),
    false
  );
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: false, dx: 95, velocityPxPerMs: 0.05, drawerWidth: width }),
    true
  );
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: false, dx: 34, velocityPxPerMs: 0.55, drawerWidth: width }),
    true
  );

  // Closing: tiny left nudge stays open; past threshold or quick flick left closes
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: true, dx: -30, velocityPxPerMs: -0.06, drawerWidth: width }),
    true
  );
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: true, dx: -90, velocityPxPerMs: -0.05, drawerWidth: width }),
    false
  );
  assert.equal(
    shouldDrawerEndOpen({ wasOpen: true, dx: -32, velocityPxPerMs: -0.52, drawerWidth: width }),
    false
  );
});

test('keyboard and mobile sidebar drawer mutually exclude each other cleanly', () => {
  // Opening sidebar dismisses focused chat composer keyboard
  assert.equal(
    shouldDismissKeyboardForDrawerOpen({
      isOpeningDrawer: true,
      isActiveElementEditable: true,
      isActiveElementInsideDrawer: false,
    }),
    true
  );
  // Does not dismiss if focus is already inside drawer (e.g. sidebar search)
  assert.equal(
    shouldDismissKeyboardForDrawerOpen({
      isOpeningDrawer: true,
      isActiveElementEditable: true,
      isActiveElementInsideDrawer: true,
    }),
    false
  );

  // Focusing chat composer while drawer is open closes drawer
  assert.equal(
    shouldCloseDrawerOnFocusIn({
      drawerOpen: true,
      isEditableTarget: true,
      isTargetInsideDrawer: false,
    }),
    true
  );
  // Focusing sidebar search input while drawer is open keeps drawer open
  assert.equal(
    shouldCloseDrawerOnFocusIn({
      drawerOpen: true,
      isEditableTarget: true,
      isTargetInsideDrawer: true,
    }),
    false
  );

  // Keyboard actively shrinking viewport closes drawer
  assert.equal(
    shouldCloseDrawerOnKeyboardResize({
      drawerOpen: true,
      prevViewportHeight: 844,
      nextViewportHeight: 460,
      layoutHeight: 844,
      isFocusInsideDrawer: false,
    }),
    true
  );
  // Keyboard dismissing (viewport growing from 460 -> 580) must NOT close newly opened drawer
  assert.equal(
    shouldCloseDrawerOnKeyboardResize({
      drawerOpen: true,
      prevViewportHeight: 460,
      nextViewportHeight: 580,
      layoutHeight: 844,
      isFocusInsideDrawer: false,
    }),
    false
  );
  // Keyboard opening for sidebar's own search input must NOT close drawer
  assert.equal(
    shouldCloseDrawerOnKeyboardResize({
      drawerOpen: true,
      prevViewportHeight: 844,
      nextViewportHeight: 460,
      layoutHeight: 844,
      isFocusInsideDrawer: true,
    }),
    false
  );
});
