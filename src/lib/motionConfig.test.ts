import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OVERLAY_TRANSITION_DURATION,
  PAGE_TRANSITION_DURATION,
  SMOOTH_EASE,
  modalDialogVariants,
  pageRouteVariants,
  voiceOverlayVariants,
} from './motionConfig';

test('page and overlay transitions enforce exact 0.3s smooth duration', () => {
  assert.equal(PAGE_TRANSITION_DURATION, 0.3);
  assert.equal(OVERLAY_TRANSITION_DURATION, 0.3);
  assert.equal(SMOOTH_EASE.length, 4);
  for (const point of SMOOTH_EASE) {
    assert.ok(point >= 0 && point <= 1, 'Cubic bezier control points stay within [0, 1]');
  }
});

test('page, modal, and voice overlay variants define initial, animate, and exit states using compositor-only props', () => {
  const disallowedLayoutKeys = new Set(['width', 'height', 'top', 'left', 'margin', 'padding']);
  for (const variantSet of [pageRouteVariants, modalDialogVariants, voiceOverlayVariants]) {
    assert.ok(variantSet.initial && variantSet.animate && variantSet.exit);
    for (const state of [variantSet.initial, variantSet.animate, variantSet.exit]) {
      if (state && typeof state === 'object') {
        for (const key of Object.keys(state)) {
          assert.equal(
            disallowedLayoutKeys.has(key),
            false,
            `Unexpected layout property animated: ${key}`
          );
        }
      }
    }
  }
});
