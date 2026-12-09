import crypto from 'node:crypto';
import type { BillingCycle, GatewayStatusInfo } from '../shared/types';
import { getNextCycleDate, verifyBkashExecutePayload } from '../shared/billingLogic';
import { calculateManualBdtAmount } from '../shared/manualPaymentLogic';
import { db, getManualPaymentConfig } from './db';
import { adjustCreditsAtomic } from './creditService';

export function getPaymentGatewayStatuses(): GatewayStatusInfo[] {
  return [
    {
      gateway: 'stripe',
      label: 'Stripe Checkout',
      region: 'Global (Cards, Apple Pay, Google Pay)',
      currencies: ['USD'],
      configured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      requiredEnvVars: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    },
    {
      gateway: 'sslcommerz',
      label: 'SSLCommerz',
      region: 'Bangladesh (Visa, Mastercard, Nagad, Mobile Banking)',
      currencies: ['BDT', 'USD'],
      configured: Boolean(process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWD),
      requiredEnvVars: ['SSLCOMMERZ_STORE_ID', 'SSLCOMMERZ_STORE_PASSWD'],
    },
    {
      gateway: 'bkash',
      label: 'bKash Tokenized Checkout',
      region: 'Bangladesh (bKash Wallet)',
      currencies: ['BDT'],
      configured: Boolean(
        process.env.BKASH_APP_KEY &&
          process.env.BKASH_APP_SECRET &&
          process.env.BKASH_USERNAME &&
          process.env.BKASH_PASSWORD
      ),
      requiredEnvVars: ['BKASH_APP_KEY', 'BKASH_APP_SECRET', 'BKASH_USERNAME', 'BKASH_PASSWORD'],
    },
  ];
}

export async function initiateGatewayCheckout(params: {
  userId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  amountUsd: number;
  billingCycle: BillingCycle;
  gateway: 'stripe' | 'sslcommerz' | 'bkash';
}): Promise<{
  paymentId: string;
  status: 'redirect_ready' | 'unconfigured_gateway' | 'gateway_error';
  checkoutUrl?: string;
  message: string;
  missingEnvVars?: string[];
}> {
  const paymentId = 'pay-' + crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');

  const statuses = getPaymentGatewayStatuses();
  const gwInfo = statuses.find((s) => s.gateway === params.gateway);

  if (!gwInfo || !gwInfo.configured) {
    db.prepare(`
      INSERT INTO payments (
        id, user_id, plan_id, billing_cycle, amount_usd, currency, gateway,
        gateway_session_id, status, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'unconfigured_gateway', ?, ?, ?)
    `).run(
      paymentId,
      params.userId,
      params.planId,
      params.billingCycle,
      params.amountUsd,
      params.gateway === 'bkash' ? 'BDT' : 'USD',
      params.gateway,
      JSON.stringify({ reason: 'Gateway credentials unset on server' }),
      nowIso,
      nowIso
    );

    return {
      paymentId,
      status: 'unconfigured_gateway',
      missingEnvVars: gwInfo?.requiredEnvVars ?? [],
      message: `${gwInfo?.label ?? params.gateway} is not configured on this server. Set ${
        gwInfo?.requiredEnvVars.join(', ')
      } in your server environment to enable live verified checkout. Payments are never auto-approved without real gateway verification.`,
    };
  }

  // Real Stripe Checkout Session creation
  if (params.gateway === 'stripe') {
    const stripeKey = process.env.STRIPE_SECRET_KEY!;
    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('customer_email', params.userEmail);
    form.set('success_url', `${appUrl}/?checkout=success&gateway=stripe&payment_id=${paymentId}`);
    form.set('cancel_url', `${appUrl}/?checkout=canceled&gateway=stripe&payment_id=${paymentId}`);
    form.set('line_items[0][price_data][currency]', 'usd');
    form.set('line_items[0][price_data][unit_amount]', String(Math.round(params.amountUsd * 100)));
    form.set(
      'line_items[0][price_data][product_data][name]',
      `SostaAI — ${params.planName} (${params.billingCycle})`
    );
    form.set('line_items[0][quantity]', '1');
    form.set('metadata[paymentId]', paymentId);
    form.set('metadata[userId]', params.userId);
    form.set('metadata[planId]', params.planId);
    form.set('metadata[billingCycle]', params.billingCycle);

    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await resp.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!resp.ok || !data.url || !data.id) {
      db.prepare(`
        INSERT INTO payments (
          id, user_id, plan_id, billing_cycle, amount_usd, currency, gateway,
          gateway_session_id, status, metadata_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'USD', 'stripe', NULL, 'failed', ?, ?, ?)
      `).run(
        paymentId,
        params.userId,
        params.planId,
        params.billingCycle,
        params.amountUsd,
        JSON.stringify({ error: data.error?.message || 'Stripe session failed' }),
        nowIso,
        nowIso
      );
      return {
        paymentId,
        status: 'gateway_error',
        message: data.error?.message || 'Stripe could not create a checkout session.',
      };
    }

    db.prepare(`
      INSERT INTO payments (
        id, user_id, plan_id, billing_cycle, amount_usd, currency, gateway,
        gateway_session_id, status, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'USD', 'stripe', ?, 'pending', '{}', ?, ?)
    `).run(paymentId, params.userId, params.planId, params.billingCycle, params.amountUsd, data.id, nowIso, nowIso);

    return {
      paymentId,
      status: 'redirect_ready',
      checkoutUrl: data.url,
      message: 'Stripe Checkout session created. Complete payment to activate your plan.',
    };
  }

  // Real SSLCommerz Session Initiation
  if (params.gateway === 'sslcommerz') {
    const isSandbox = process.env.SSLCOMMERZ_IS_SANDBOX !== 'false';
    const endpoint = isSandbox
      ? 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php'
      : 'https://securepay.sslcommerz.com/gwprocess/v4/api.php';
    const bdtAmount = calculateManualBdtAmount(params.amountUsd, getManualPaymentConfig().bdtRate);
    const form = new URLSearchParams({
      store_id: process.env.SSLCOMMERZ_STORE_ID!,
      store_passwd: process.env.SSLCOMMERZ_STORE_PASSWD!,
      total_amount: String(bdtAmount),
      currency: 'BDT',
      tran_id: paymentId,
      success_url: `${appUrl}/api/payments/webhook/sslcommerz?redirect=1`,
      fail_url: `${appUrl}/?checkout=failed&gateway=sslcommerz&payment_id=${paymentId}`,
      cancel_url: `${appUrl}/?checkout=canceled&gateway=sslcommerz&payment_id=${paymentId}`,
      ipn_url: `${appUrl}/api/payments/webhook/sslcommerz`,
      product_name: `SostaAI ${params.planName} (${params.billingCycle})`,
      product_category: 'SaaS',
      product_profile: 'non-physical-goods',
      cus_name: params.userName,
      cus_email: params.userEmail,
      cus_add1: 'Dhaka',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      cus_phone: '01700000000',
      shipping_method: 'NO',
    });

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const data = (await resp.json()) as {
      status?: string;
      GatewayPageURL?: string;
      sessionkey?: string;
      failedreason?: string;
    };

    if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
      return {
        paymentId,
        status: 'gateway_error',
        message: data.failedreason || 'SSLCommerz rejected checkout initialization.',
      };
    }

    db.prepare(`
      INSERT INTO payments (
        id, user_id, plan_id, billing_cycle, amount_usd, currency, gateway,
        gateway_session_id, status, metadata_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'BDT', 'sslcommerz', ?, 'pending', ?, ?, ?)
    `).run(
      paymentId,
      params.userId,
      params.planId,
      params.billingCycle,
      params.amountUsd,
      data.sessionkey ?? paymentId,
      JSON.stringify({ bdtAmount }),
      nowIso,
      nowIso
    );

    return {
      paymentId,
      status: 'redirect_ready',
      checkoutUrl: data.GatewayPageURL,
      message: 'SSLCommerz checkout URL created.',
    };
  }

  // Real bKash Tokenized Checkout Initiation
  const baseUrl = (
    process.env.BKASH_BASE_URL || 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
  ).replace(/\/$/, '');
  const tokenResp = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      username: process.env.BKASH_USERNAME!,
      password: process.env.BKASH_PASSWORD!,
    },
    body: JSON.stringify({
      app_key: process.env.BKASH_APP_KEY!,
      app_secret: process.env.BKASH_APP_SECRET!,
    }),
  });
  const tokenData = (await tokenResp.json()) as { id_token?: string; statusMessage?: string };
  if (!tokenResp.ok || !tokenData.id_token) {
    return {
      paymentId,
      status: 'gateway_error',
      message: tokenData.statusMessage || 'bKash token grant failed.',
    };
  }

  const bdtAmount = calculateManualBdtAmount(params.amountUsd, getManualPaymentConfig().bdtRate);
  const createResp = await fetch(`${baseUrl}/tokenized/checkout/create`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: tokenData.id_token,
      'X-APP-Key': process.env.BKASH_APP_KEY!,
    },
    body: JSON.stringify({
      mode: '0011',
      payerReference: params.userId,
      callbackURL: `${appUrl}/api/payments/webhook/bkash`,
      amount: String(bdtAmount),
      currency: 'BDT',
      intent: 'sale',
      merchantInvoiceNumber: paymentId,
    }),
  });
  const createData = (await createResp.json()) as {
    paymentID?: string;
    bkashURL?: string;
    statusMessage?: string;
  };
  if (!createResp.ok || !createData.bkashURL || !createData.paymentID) {
    return {
      paymentId,
      status: 'gateway_error',
      message: createData.statusMessage || 'bKash payment creation failed.',
    };
  }

  db.prepare(`
    INSERT INTO payments (
      id, user_id, plan_id, billing_cycle, amount_usd, currency, gateway,
      gateway_session_id, status, metadata_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'BDT', 'bkash', ?, 'pending', ?, ?, ?)
  `).run(
    paymentId,
    params.userId,
    params.planId,
    params.billingCycle,
    params.amountUsd,
    createData.paymentID,
    JSON.stringify({ bdtAmount }),
    nowIso,
    nowIso
  );

  return {
    paymentId,
    status: 'redirect_ready',
    checkoutUrl: createData.bkashURL,
    message: 'bKash checkout session created.',
  };
}

export function activateVerifiedSubscriptionPayment(paymentId: string): boolean {
  const tx = db.transaction(() => {
    const payment = db
      .prepare('SELECT * FROM payments WHERE id = ?')
      .get(paymentId) as
      | {
          id: string;
          user_id: string;
          plan_id: string;
          billing_cycle: BillingCycle;
          gateway: 'stripe' | 'sslcommerz' | 'bkash' | 'manual';
          gateway_session_id: string | null;
          status: string;
        }
      | undefined;

    if (!payment || payment.status === 'verified') return false;

    const plan = db
      .prepare('SELECT id, name, monthly_credits FROM subscription_plans WHERE id = ?')
      .get(payment.plan_id) as { id: string; name: string; monthly_credits: number } | undefined;
    if (!plan) return false;

    const nowIso = new Date().toISOString();
    const nextRenewal = getNextCycleDate(payment.billing_cycle);

    db.prepare('UPDATE payments SET status = ?, updated_at = ? WHERE id = ?').run(
      'verified',
      nowIso,
      payment.id
    );

    db.prepare(
      'UPDATE users SET plan_id = ?, billing_cycle = ?, cycle_renews_at = ?, updated_at = ? WHERE id = ?'
    ).run(plan.id, payment.billing_cycle, nextRenewal, nowIso, payment.user_id);

    db.prepare(
      "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE user_id = ? AND status = 'active'"
    ).run(nowIso, payment.user_id);

    db.prepare(`
      INSERT INTO subscriptions (
        id, user_id, plan_id, billing_cycle, status, gateway, external_sub_id,
        current_period_start, current_period_end, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
    `).run(
      'sub-' + crypto.randomUUID(),
      payment.user_id,
      plan.id,
      payment.billing_cycle,
      payment.gateway,
      payment.gateway_session_id,
      nowIso,
      nextRenewal,
      nowIso,
      nowIso
    );

    adjustCreditsAtomic({
      userId: payment.user_id,
      delta: plan.monthly_credits,
      type: 'plan_upgrade',
      description: `Verified ${plan.name} (${payment.billing_cycle}) subscription activation`,
      idempotencyKey: `pay-activate:${payment.id}`,
    });

    return true;
  });

  return tx();
}

export async function executeAndVerifyBkashPayment(gatewayPaymentId: string): Promise<{
  ok: boolean;
  paymentId?: string;
  error?: string;
}> {
  const cleanedGatewayId = gatewayPaymentId.trim();
  if (!cleanedGatewayId) {
    return { ok: false, error: 'Missing bKash paymentID.' };
  }

  const paymentRow = db
    .prepare(
      `SELECT id, amount_usd, metadata_json, status
       FROM payments
       WHERE gateway_session_id = ? AND gateway = 'bkash'`
    )
    .get(cleanedGatewayId) as
    | { id: string; amount_usd: number; metadata_json: string | null; status: string }
    | undefined;

  if (!paymentRow) {
    return { ok: false, error: 'bKash payment session not found.' };
  }

  if (paymentRow.status === 'verified') {
    return { ok: true, paymentId: paymentRow.id };
  }

  if (
    !process.env.BKASH_APP_KEY ||
    !process.env.BKASH_APP_SECRET ||
    !process.env.BKASH_USERNAME ||
    !process.env.BKASH_PASSWORD
  ) {
    return { ok: false, paymentId: paymentRow.id, error: 'bKash credentials are not configured.' };
  }

  let expectedAmountBdt = calculateManualBdtAmount(
    Number(paymentRow.amount_usd),
    getManualPaymentConfig().bdtRate
  );
  try {
    const meta = JSON.parse(paymentRow.metadata_json || '{}') as { bdtAmount?: number };
    if (typeof meta.bdtAmount === 'number' && meta.bdtAmount > 0) {
      expectedAmountBdt = meta.bdtAmount;
    }
  } catch {
    // Fallback to USD * 120 conversion
  }

  const baseUrl = (
    process.env.BKASH_BASE_URL || 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
  ).replace(/\/$/, '');

  const tokenResp = await fetch(`${baseUrl}/tokenized/checkout/token/grant`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      username: process.env.BKASH_USERNAME,
      password: process.env.BKASH_PASSWORD,
    },
    body: JSON.stringify({
      app_key: process.env.BKASH_APP_KEY,
      app_secret: process.env.BKASH_APP_SECRET,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const tokenData = (await tokenResp.json()) as { id_token?: string; statusMessage?: string };
  if (!tokenResp.ok || !tokenData.id_token) {
    return {
      ok: false,
      paymentId: paymentRow.id,
      error: tokenData.statusMessage || 'bKash token grant failed during verification.',
    };
  }

  const execResp = await fetch(`${baseUrl}/tokenized/checkout/execute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: tokenData.id_token,
      'X-APP-Key': process.env.BKASH_APP_KEY,
    },
    body: JSON.stringify({ paymentID: cleanedGatewayId }),
    signal: AbortSignal.timeout(15000),
  });
  const execData = (await execResp.json()) as {
    statusCode?: string;
    statusMessage?: string;
    transactionStatus?: string;
    paymentID?: string;
    merchantInvoiceNumber?: string;
    amount?: string | number;
    currency?: string;
  };

  if (!execResp.ok) {
    return {
      ok: false,
      paymentId: paymentRow.id,
      error: execData.statusMessage || 'bKash payment execution failed.',
    };
  }

  const check = verifyBkashExecutePayload({
    payload: execData,
    expectedPaymentId: cleanedGatewayId,
    expectedInvoice: paymentRow.id,
    expectedAmountBdt,
  });

  if (!check.valid) {
    return {
      ok: false,
      paymentId: paymentRow.id,
      error: check.reason || 'bKash verification failed.',
    };
  }

  activateVerifiedSubscriptionPayment(paymentRow.id);
  return { ok: true, paymentId: paymentRow.id };
}

