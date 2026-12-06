import test from 'node:test';
import assert from 'node:assert/strict';
import type { AIModelRecord } from '../../shared/types';
import {
  buildModelOptionMeta,
  formatModelTriggerLabel,
  getNextDropdownIndex,
} from './modelDropdownUtils';

const sampleModel: AIModelRecord = {
  id: 'mod-1',
  providerId: 'prov-1',
  providerSlug: 'google',
  providerName: 'Google',
  providerConfigured: true,
  providerActive: true,
  modelKey: 'gemini-4-flash',
  displayName: 'Gemini 4 Flash',
  description: 'Fast everyday reasoning and multimodal chat.',
  capabilities: ['chat', 'vision'],
  creditCostBase: 1,
  creditCostPer1kTokens: 1,
  providerInputCostPer1m: 0.1,
  providerOutputCostPer1m: 0.4,
  maxInputTokens: 128000,
  maxOutputTokens: 8192,
  minPlanTier: 0,
  isActive: true,
  accessibleOnCurrentPlan: true,
};

test('getNextDropdownIndex cycles forward and backward cleanly', () => {
  assert.equal(getNextDropdownIndex(0, 'next', 3), 1);
  assert.equal(getNextDropdownIndex(2, 'next', 3), 0);
  assert.equal(getNextDropdownIndex(0, 'prev', 3), 2);
  assert.equal(getNextDropdownIndex(-1, 'next', 3), 0);
  assert.equal(getNextDropdownIndex(-1, 'prev', 3), 2);
  assert.equal(getNextDropdownIndex(1, 'first', 3), 0);
  assert.equal(getNextDropdownIndex(1, 'last', 3), 2);
  assert.equal(getNextDropdownIndex(0, 'next', 0), -1);
});

test('formatModelTriggerLabel trims name and falls back gracefully', () => {
  assert.equal(formatModelTriggerLabel(sampleModel), 'Gemini 4 Flash');
  assert.equal(formatModelTriggerLabel(null, 'Zelora AI'), 'Zelora AI');
});

test('buildModelOptionMeta handles free, credited, and upgrade-locked models', () => {
  const normal = buildModelOptionMeta(sampleModel, false);
  assert.equal(normal.creditLabel, '1 cr');
  assert.equal(normal.requiresUpgrade, false);

  const locked = buildModelOptionMeta(
    { ...sampleModel, creditCostBase: 0, accessibleOnCurrentPlan: false },
    false
  );
  assert.equal(locked.creditLabel, 'Free');
  assert.equal(locked.requiresUpgrade, true);

  const guestLocked = buildModelOptionMeta(
    { ...sampleModel, accessibleOnCurrentPlan: false },
    true
  );
  assert.equal(guestLocked.requiresUpgrade, false);
});
