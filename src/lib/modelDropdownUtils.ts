import type { AIModelRecord } from '../../shared/types';

export interface ModelDropdownOptionMeta {
  id: string;
  title: string;
  subtitle: string;
  creditLabel: string;
  requiresUpgrade: boolean;
}

/**
 * Computes next highlighted option index for keyboard navigation (wraps cleanly).
 */
export function getNextDropdownIndex(
  currentIndex: number,
  direction: 'next' | 'prev' | 'first' | 'last',
  total: number
): number {
  if (total <= 0) return -1;
  if (direction === 'first') return 0;
  if (direction === 'last') return total - 1;
  if (currentIndex < 0 || currentIndex >= total) {
    return direction === 'next' ? 0 : total - 1;
  }
  if (direction === 'next') {
    return (currentIndex + 1) % total;
  }
  return (currentIndex - 1 + total) % total;
}

/**
 * Formats a concise, readable trigger label for the top bar model switcher
 * without exposing internal provider suffixes.
 */
export function formatModelTriggerLabel(model: AIModelRecord | null, fallback = 'Select model'): string {
  if (!model) return fallback;
  const trimmed = model.displayName.trim();
  return trimmed || fallback;
}

/**
 * Builds structured display metadata for each option in the animated model dropdown.
 */
export function buildModelOptionMeta(
  model: AIModelRecord,
  isGuest: boolean
): ModelDropdownOptionMeta {
  const requiresUpgrade = !isGuest && model.accessibleOnCurrentPlan === false;
  const creditLabel =
    model.creditCostBase <= 0
      ? 'Free'
      : `${model.creditCostBase} cr`;

  const subtitle = model.description?.trim()
    ? model.description.trim()
    : model.providerName?.trim() || 'AI assistant model';

  return {
    id: model.id,
    title: model.displayName.trim(),
    subtitle,
    creditLabel,
    requiresUpgrade,
  };
}
