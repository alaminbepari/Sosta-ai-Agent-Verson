import crypto from 'node:crypto';
import {
  getNextCycleDate,
  shouldResetBillingCycle,
  validateCreditBalance,
} from '../shared/billingLogic';
import { db } from './db';

export function refreshUserBillingCycleIfDue(userId: string): void {
  const tx = db.transaction(() => {
    const row = db
      .prepare(
        `SELECT u.id, u.credits_balance, u.billing_cycle, u.cycle_renews_at,
                p.monthly_credits, p.name as plan_name
         FROM users u
         JOIN subscription_plans p ON p.id = u.plan_id
         WHERE u.id = ?`
      )
      .get(userId) as
      | {
          id: string;
          credits_balance: number;
          billing_cycle: 'monthly' | 'yearly';
          cycle_renews_at: string;
          monthly_credits: number;
          plan_name: string;
        }
      | undefined;

    if (!row) return;
    if (!shouldResetBillingCycle(row.cycle_renews_at)) return;

    const nowIso = new Date().toISOString();
    const nextRenewal = getNextCycleDate(row.billing_cycle);
    const delta = row.monthly_credits - row.credits_balance;

    db.prepare(
      'UPDATE users SET credits_balance = ?, cycle_renews_at = ?, updated_at = ? WHERE id = ?'
    ).run(row.monthly_credits, nextRenewal, nowIso, userId);

    db.prepare(`
      INSERT INTO credit_transactions (id, user_id, amount, balance_after, type, description, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, 'cycle_reset', ?, ?, ?)
    `).run(
      'ctx-' + crypto.randomUUID(),
      userId,
      delta,
      row.monthly_credits,
      `Monthly credit reset for ${row.plan_name} plan`,
      `reset:${userId}:${row.cycle_renews_at}`,
      nowIso
    );
  });
  tx();
}

export function deductCreditsAtomic(params: {
  userId: string;
  amount: number;
  description: string;
  idempotencyKey: string;
}): { ok: true; balanceAfter: number; alreadyCharged?: boolean } | { ok: false; error: string } {
  const safeAmount = Math.max(1, Math.ceil(params.amount));

  const tx = db.transaction(() => {
    const existing = db
      .prepare('SELECT balance_after FROM credit_transactions WHERE idempotency_key = ?')
      .get(params.idempotencyKey) as { balance_after: number } | undefined;

    if (existing) {
      return { ok: true as const, balanceAfter: existing.balance_after, alreadyCharged: true };
    }

    const userRow = db
      .prepare('SELECT credits_balance FROM users WHERE id = ?')
      .get(params.userId) as { credits_balance: number } | undefined;

    if (!userRow) {
      return { ok: false as const, error: 'User account not found.' };
    }

    const check = validateCreditBalance(userRow.credits_balance, safeAmount);
    if (!check.sufficient) {
      return {
        ok: false as const,
        error: `Insufficient credits. This request requires ${safeAmount} credits, and you have ${userRow.credits_balance} remaining.`,
      };
    }

    const newBalance = userRow.credits_balance - safeAmount;
    const nowIso = new Date().toISOString();

    db.prepare('UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?').run(
      newBalance,
      nowIso,
      params.userId
    );

    db.prepare(`
      INSERT INTO credit_transactions (id, user_id, amount, balance_after, type, description, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, 'usage', ?, ?, ?)
    `).run(
      'ctx-' + crypto.randomUUID(),
      params.userId,
      -safeAmount,
      newBalance,
      params.description,
      params.idempotencyKey,
      nowIso
    );

    return { ok: true as const, balanceAfter: newBalance };
  });

  return tx();
}

export function adjustCreditsAtomic(params: {
  userId: string;
  delta: number;
  type: 'admin_adjustment' | 'plan_upgrade' | 'refund';
  description: string;
  idempotencyKey?: string;
}): { ok: true; balanceAfter: number; alreadyApplied?: boolean } | { ok: false; error: string } {
  const tx = db.transaction(() => {
    if (params.idempotencyKey) {
      const existing = db
        .prepare('SELECT balance_after FROM credit_transactions WHERE idempotency_key = ?')
        .get(params.idempotencyKey) as { balance_after: number } | undefined;
      if (existing) {
        return { ok: true as const, balanceAfter: existing.balance_after, alreadyApplied: true };
      }
    }

    const userRow = db
      .prepare('SELECT credits_balance FROM users WHERE id = ?')
      .get(params.userId) as { credits_balance: number } | undefined;
    if (!userRow) {
      return { ok: false as const, error: 'User not found.' };
    }

    const nextBalance = Math.max(0, userRow.credits_balance + Math.trunc(params.delta));
    const appliedDelta = nextBalance - userRow.credits_balance;
    const nowIso = new Date().toISOString();

    db.prepare('UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?').run(
      nextBalance,
      nowIso,
      params.userId
    );

    db.prepare(`
      INSERT INTO credit_transactions (id, user_id, amount, balance_after, type, description, idempotency_key, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'ctx-' + crypto.randomUUID(),
      params.userId,
      appliedDelta,
      nextBalance,
      params.type,
      params.description,
      params.idempotencyKey ?? null,
      nowIso
    );

    return { ok: true as const, balanceAfter: nextBalance };
  });

  return tx();
}
