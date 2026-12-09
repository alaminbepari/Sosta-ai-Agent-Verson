import { useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  staggerContainerVariants,
  staggerItemVariants,
} from '../lib/motionConfig';
import {
  AlertCircle,
  Check,
  Clock,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Moon,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculatePlanEffectivePricing,
  formatPaymentAmount,
  formatUsdPrice,
  isChatCapableModel,
  isPromoCampaignActive,
  isSafeExternalCheckoutUrl,
} from '../../shared/billingLogic';
import {
  calculateManualBdtAmount,
  isManualMethodReady,
} from '../../shared/manualPaymentLogic';
import type {
  AIModelRecord,
  BillingCycle,
  CreditTransactionRecord,
  GatewayStatusInfo,
  ManualPaymentConfig,
  ManualPaymentMethod,
  PaymentRecord,
  PromoCampaignConfig,
  SubscriptionPlanRecord,
  SubscriptionRecord,
  UsageLogRecord,
  UserProfile,
} from '../../shared/types';
import { api } from '../lib/api';
import { loadFirestorePaymentConfig } from '../lib/firestoreSync';
import type { LegalDocType } from './LegalPageView';
import { ManualPaymentModal } from './ManualPaymentModal';
import { ModelSelectorDropdown } from './ModelSelectorDropdown';
import { PWAInstallButton } from './PWAInstallButton';

/* ===================== USAGE & CREDITS VIEW ===================== */
export function UsageCreditsView({
  user,
  onUserUpdated,
}: {
  user: UserProfile;
  onUserUpdated?: (u: UserProfile) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [totals, setTotals] = useState({ totalRequests: 0, totalTokens: 0, totalCreditsUsed: 0 });
  const [logs, setLogs] = useState<UsageLogRecord[]>([]);
  const [transactions, setTransactions] = useState<CreditTransactionRecord[]>([]);
  const [tab, setTab] = useState<'usage' | 'ledger'>('usage');
  const onUserUpdatedRef = useRef(onUserUpdated);
  onUserUpdatedRef.current = onUserUpdated;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .getUsage()
      .then((data) => {
        if (!active) return;
        setTotals(data.totals);
        setLogs(data.usageLogs);
        setTransactions(data.transactions);
        if (data.user) {
          onUserUpdatedRef.current?.(data.user);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load usage data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const chartData = Object.values(
    logs.reduce<Record<string, { day: string; credits: number; requests: number }>>((acc, log) => {
      const day = log.createdAt.slice(0, 10);
      if (!acc[day]) acc[day] = { day, credits: 0, requests: 0 };
      acc[day].credits += log.creditsUsed;
      acc[day].requests += 1;
      return acc;
    }, {})
  ).sort((a, b) => a.day.localeCompare(b.day));

  const pctRemaining = Math.min(
    100,
    Math.round((user.creditsBalance / Math.max(1, user.planMonthlyCredits)) * 100)
  );

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 py-5 sm:py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="pb-5 border-b border-slate-200 dark:border-[#1B2030]">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Usage &amp; Credits
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track token consumption, per-model credit debits, and billing cycle resets.
          </p>
        </div>

        {loadError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {/* Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Available Credits</p>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {user.creditsBalance.toLocaleString()}
            </p>
            <div className="mt-3 h-1.5 rounded-full bg-slate-200 dark:bg-[#1B2234] overflow-hidden">
              <div
                className="h-full bg-[#4F6BFF] rounded-full"
                style={{ width: `${pctRemaining}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              of {user.planMonthlyCredits.toLocaleString()} monthly allowance
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Requests</p>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {totals.totalRequests.toLocaleString()}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Across all workspace modes
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Tokens Processed</p>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {totals.totalTokens.toLocaleString()}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Input + output tokens
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Next Cycle Reset</p>
            <p className="mt-2 font-mono text-lg font-bold text-slate-950 dark:text-white tabular-nums">
              {new Date(user.cycleRenewsAt).toLocaleDateString()}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {user.planName} · {user.billingCycle}
            </p>
          </div>
        </div>

        {/* Daily Credit Consumption Chart */}
        {chartData.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Daily Credit Consumption
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#10131C',
                      border: '1px solid #242B3E',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="credits" fill="#4F6BFF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Tabular History */}
        <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1B2030] flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0E17]">
              <button
                type="button"
                onClick={() => setTab('usage')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  tab === 'usage'
                    ? 'bg-white dark:bg-[#1A2033] text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                AI Request History ({logs.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('ledger')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  tab === 'ledger'
                    ? 'bg-white dark:bg-[#1A2033] text-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Credit Ledger ({transactions.length})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading usage records...</div>
          ) : tab === 'usage' ? (
            logs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No AI requests logged yet. Send a message in AI Chat to record live usage here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1B2030] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Model</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4 text-right">Tokens</th>
                      <th className="py-3 px-4 text-right">Credits</th>
                      <th className="py-3 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-[#1B2030]">
                    {logs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-[#141927]">
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(l.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {l.modelName || l.modelId}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 capitalize">
                          {l.mode}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                          {(l.inputTokens + l.outputTokens).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-white">
                          {l.creditsUsed > 0 ? `-${l.creditsUsed}` : '0'}
                        </td>
                        <td className="py-3 px-4 text-right text-xs">
                          <span
                            className={
                              l.status === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }
                          >
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1B2030] text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-[#1B2030]">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-[#141927]">
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(t.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {t.type.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                        {t.description}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono text-xs tabular-nums ${
                          t.amount >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {t.amount >= 0 ? `+${t.amount}` : t.amount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-white">
                        {t.balanceAfter.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ===================== SUBSCRIPTION & BILLING VIEW ===================== */
export function SubscriptionBillingView({
  mode,
  user,
  onUserUpdated,
}: {
  mode: 'subscription' | 'billing';
  user: UserProfile;
  onUserUpdated: (u: UserProfile) => void;
}) {
  const [plans, setPlans] = useState<SubscriptionPlanRecord[]>([]);
  const [gateways, setGateways] = useState<GatewayStatusInfo[]>([]);
  const [manualPayment, setManualPayment] = useState<ManualPaymentConfig | null>(null);
  const [promoCampaign, setPromoCampaign] = useState<PromoCampaignConfig | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(user.billingCycle);
  const [displayCurrency, setDisplayCurrency] = useState<'bdt' | 'usd'>('bdt');
  const [selectedGateway, setSelectedGateway] = useState<
    'manual_bkash' | 'manual_nagad' | 'stripe' | 'sslcommerz' | 'bkash'
  >('manual_bkash');
  const [manualModalPlan, setManualModalPlan] = useState<SubscriptionPlanRecord | null>(null);
  const [manualModalMethod, setManualModalMethod] = useState<ManualPaymentMethod>('bkash');
  const [loading, setLoading] = useState(true);
  const [checkoutBusyId, setCheckoutBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: 'info' | 'error';
    text: string;
    checkoutUrl?: string;
    gatewayLabel?: string;
  } | null>(null);

  const loadBilling = () => {
    setLoading(true);
    api
      .getBilling()
      .then(async (d) => {
        setPlans(d.plans);
        setGateways(d.gateways);
        setPromoCampaign(d.promoCampaign ?? null);
        let manualCfg = d.manualPayment ?? null;
        if (manualCfg && !manualCfg.bkashNumber.trim() && !manualCfg.nagadNumber.trim()) {
          const cloudBackup = await loadFirestorePaymentConfig();
          if (
            cloudBackup &&
            (cloudBackup.manualPayment.bkashNumber.trim() ||
              cloudBackup.manualPayment.nagadNumber.trim())
          ) {
            manualCfg = cloudBackup.manualPayment;
          }
        }
        setManualPayment(manualCfg);
        setSubscription(d.subscription);
        setPayments(d.payments);
        setSelectedGateway((prev) => {
          const manualBkashOn = Boolean(manualCfg?.enabled && manualCfg.bkashEnabled);
          const manualNagadOn = Boolean(manualCfg?.enabled && manualCfg.nagadEnabled);
          const visibleAuto = d.gateways.map((g) => g.gateway);

          if (prev === 'manual_bkash' && manualBkashOn) return prev;
          if (prev === 'manual_nagad' && manualNagadOn) return prev;
          if (
            (prev === 'stripe' || prev === 'sslcommerz' || prev === 'bkash') &&
            visibleAuto.includes(prev)
          ) {
            return prev;
          }

          if (manualBkashOn && isManualMethodReady(manualCfg, 'bkash')) return 'manual_bkash';
          if (manualNagadOn && isManualMethodReady(manualCfg, 'nagad')) return 'manual_nagad';
          if (manualBkashOn) return 'manual_bkash';
          if (manualNagadOn) return 'manual_nagad';
          if (visibleAuto.length > 0) return visibleAuto[0];
          return 'manual_bkash';
        });
        onUserUpdated(d.user);
      })
      .catch((err) => {
        setNotice({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to load billing details.',
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBilling();
  }, []);

  const hasManualOption = Boolean(
    manualPayment?.enabled && (manualPayment.bkashEnabled || manualPayment.nagadEnabled)
  );
  const hasAnyPaymentMethod = hasManualOption || gateways.length > 0;

  const handleCheckout = async (plan: SubscriptionPlanRecord) => {
    setNotice(null);
    const pricing = calculatePlanEffectivePricing(plan, promoCampaign);
    const amountUsd =
      billingCycle === 'yearly' ? pricing.yearlyEffectiveUsd : pricing.monthlyEffectiveUsd;

    if (amountUsd > 0 && !hasAnyPaymentMethod) {
      setNotice({
        type: 'error',
        text: 'No payment methods are currently enabled. Please contact the administrator.',
      });
      return;
    }

    if (
      amountUsd > 0 &&
      (selectedGateway === 'manual_bkash' || selectedGateway === 'manual_nagad')
    ) {
      setManualModalMethod(selectedGateway === 'manual_nagad' ? 'nagad' : 'bkash');
      setManualModalPlan(plan);
      return;
    }

    const automatedGateway: 'stripe' | 'sslcommerz' | 'bkash' =
      selectedGateway === 'manual_bkash' || selectedGateway === 'manual_nagad'
        ? gateways[0]?.gateway || 'stripe'
        : selectedGateway;

    setCheckoutBusyId(plan.id);
    try {
      const res = await api.initiateCheckout({
        planId: plan.id,
        billingCycle,
        gateway: automatedGateway,
      });
      if (res.user) {
        onUserUpdated(res.user);
      }
      if (res.checkoutUrl && isSafeExternalCheckoutUrl(res.checkoutUrl)) {
        setNotice({
          type: 'info',
          text: `Checkout session created via ${automatedGateway.toUpperCase()}. Click below to complete payment securely.`,
          checkoutUrl: res.checkoutUrl,
          gatewayLabel: automatedGateway.toUpperCase(),
        });
      } else {
        setNotice({ type: 'info', text: res.message });
      }
      loadBilling();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to initiate payment checkout.',
      });
      loadBilling();
    } finally {
      setCheckoutBusyId(null);
    }
  };

  const handleCancelSubscription = async () => {
    setNotice(null);
    try {
      const res = await api.cancelSubscription();
      onUserUpdated(res.user);
      setNotice({ type: 'info', text: 'Subscription canceled and reverted to Free tier.' });
      loadBilling();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not cancel subscription.',
      });
    }
  };

  if (loading) {
    return (
      <div className="h-full overflow-y-auto px-4 sm:px-6 py-8">
        <div className="max-w-6xl mx-auto space-y-6 animate-pulse">
          <div className="h-16 rounded-2xl bg-slate-200/70 dark:bg-[#141928]" />
          <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-[#141928]" />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="h-96 rounded-2xl bg-slate-200/70 dark:bg-[#141928]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const formatCompactCredits = (credits: number) => {
    if (credits >= 1_000_000) {
      const m = credits / 1_000_000;
      return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
    }
    if (credits >= 1_000) {
      return `${Math.round(credits / 1_000)}K`;
    }
    return String(credits);
  };

  const bdtRate = manualPayment?.bdtRate ?? 120;
  const isManualSelected =
    selectedGateway === 'manual_bkash' || selectedGateway === 'manual_nagad';
  const showBdtPrimary = hasManualOption && displayCurrency === 'bdt';
  const creditPercentRemaining = Math.max(
    0,
    Math.min(100, Math.round((user.creditsBalance / Math.max(1, user.planMonthlyCredits)) * 100))
  );

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 py-5 sm:py-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero Header & Cycle / Currency Controls */}
        <div className="pb-5 border-b border-slate-200 dark:border-[#1B2030] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4F6BFF]/10 text-[#4F6BFF] text-[11px] font-semibold mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{mode === 'subscription' ? 'Affordable All-In-One AI Plans' : 'Verified Billing Ledger'}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              {mode === 'subscription' ? 'Upgrade Your AI Workspace' : 'Billing History'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {mode === 'subscription'
                ? 'Access ChatGPT, Gemini, Claude, Grok, Image & Video Studios at pocket-friendly pricing.'
                : 'Complete invoice and payment verification audit log.'}
            </p>
          </div>

          {mode === 'subscription' && (
            <div className="flex flex-wrap items-center gap-2.5">
              {hasManualOption && (
                <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C]">
                  <button
                    type="button"
                    onClick={() => setDisplayCurrency('bdt')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      displayCurrency === 'bdt'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    ৳ BDT
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayCurrency('usd')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      displayCurrency === 'usd'
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    $ USD
                  </button>
                </div>
              )}

              <div className="inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] shadow-sm">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    billingCycle === 'monthly'
                      ? 'bg-[#4F6BFF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    billingCycle === 'yearly'
                      ? 'bg-[#4F6BFF] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>Yearly</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      billingCycle === 'yearly'
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    Save 20%
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              notice.type === 'error'
                ? 'border-amber-300 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200'
                : 'border-indigo-300 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-900 dark:text-indigo-200'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{notice.text}</span>
            </div>
            {notice.checkoutUrl && isSafeExternalCheckoutUrl(notice.checkoutUrl) && (
              <a
                href={notice.checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4F6BFF] hover:bg-[#3E58E8] text-white font-semibold whitespace-nowrap shrink-0 transition-colors"
              >
                <span>Continue to {notice.gatewayLabel || 'Payment'}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {mode === 'subscription' ? (
          <>
            {/* Active Plan Summary Strip */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-5 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Active Workspace Plan
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {user.planName} · {user.billingCycle}
                  </span>
                  {subscription && (
                    <span className="text-[11px] font-mono text-slate-400">
                      via {subscription.gateway}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-mono tabular-nums">
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {user.creditsBalance.toLocaleString()} / {user.planMonthlyCredits.toLocaleString()} credits left ({creditPercentRemaining}%)
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Renews {new Date(user.cycleRenewsAt).toLocaleDateString()}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-100 dark:bg-[#1A2033] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#4F6BFF] to-[#10B981] transition-all duration-300"
                    style={{ width: `${creditPercentRemaining}%` }}
                  />
                </div>
              </div>

              {user.planSlug !== 'free' && (
                <button
                  type="button"
                  onClick={handleCancelSubscription}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-[#242B3E] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#171C2C] whitespace-nowrap shrink-0 transition-colors"
                >
                  Cancel to Free Plan
                </button>
              )}
            </div>

            {/* Pending Manual Payment Requests */}
            {payments.some((p) => p.gateway === 'manual' && p.status === 'pending') && (
              <div className="rounded-xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>Pending Manual Payment Verification</span>
                </div>
                <div className="space-y-1.5">
                  {payments
                    .filter((p) => p.gateway === 'manual' && p.status === 'pending')
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900/90 dark:text-amber-100/90"
                      >
                        <span>
                          <strong>{p.manualMeta?.manualMethod === 'nagad' ? 'Nagad' : 'bKash'}</strong>{' '}
                          · {p.planName} ({p.billingCycle}) · TrxID:{' '}
                          <span className="font-mono font-semibold">{p.manualMeta?.trxId || '—'}</span>
                        </span>
                        <span className="font-mono tabular-nums">
                          ৳{(p.manualMeta?.bdtAmount || calculateManualBdtAmount(p.amountUsd, bdtRate)).toLocaleString()} BDT · Awaiting Admin Approval
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Compact Single-Row Payment Method Selector */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 shrink-0">
                <CreditCard className="w-4 h-4 text-[#4F6BFF]" />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Pay With:
                </span>
                {hasManualOption && (
                  <span className="text-[11px] font-mono text-slate-400">
                    (1 USD = ৳{bdtRate})
                  </span>
                )}
              </div>

              {!hasAnyPaymentMethod ? (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  No payment methods enabled right now. Contact admin.
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {hasManualOption && manualPayment?.bkashEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGateway('manual_bkash');
                        setDisplayCurrency('bdt');
                      }}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                        selectedGateway === 'manual_bkash'
                          ? 'border-[#E2136E] bg-[#E2136E]/10 text-[#C60E5F] dark:text-[#FF6CA8] ring-1 ring-[#E2136E]/30'
                          : 'border-slate-200 dark:border-[#242B3E] text-slate-700 dark:text-slate-300 hover:border-[#E2136E]/50'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#E2136E]" />
                      <span>bKash</span>
                      <span className="text-[10px] font-mono opacity-80">
                        {isManualMethodReady(manualPayment, 'bkash') ? '৳ BDT' : 'Unset'}
                      </span>
                    </button>
                  )}

                  {hasManualOption && manualPayment?.nagadEnabled && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGateway('manual_nagad');
                        setDisplayCurrency('bdt');
                      }}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                        selectedGateway === 'manual_nagad'
                          ? 'border-[#F15A24] bg-[#F15A24]/10 text-[#D94D1B] dark:text-[#FF8A5C] ring-1 ring-[#F15A24]/30'
                          : 'border-slate-200 dark:border-[#242B3E] text-slate-700 dark:text-slate-300 hover:border-[#F15A24]/50'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5 text-[#F15A24]" />
                      <span>Nagad</span>
                      <span className="text-[10px] font-mono opacity-80">
                        {isManualMethodReady(manualPayment, 'nagad') ? '৳ BDT' : 'Unset'}
                      </span>
                    </button>
                  )}

                  {gateways.map((gw) => (
                    <button
                      key={gw.gateway}
                      type="button"
                      onClick={() => {
                        setSelectedGateway(gw.gateway);
                        if (gw.gateway === 'stripe') setDisplayCurrency('usd');
                      }}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-all ${
                        selectedGateway === gw.gateway
                          ? 'border-[#4F6BFF] bg-[#4F6BFF]/10 text-[#4F6BFF] ring-1 ring-[#4F6BFF]/30'
                          : 'border-slate-200 dark:border-[#242B3E] text-slate-700 dark:text-slate-300 hover:border-[#4F6BFF]/50'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{gw.label}</span>
                      <span className="text-[10px] font-mono opacity-80">
                        {gw.configured ? gw.currencies[0] : 'Unset'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active Promotional Offer Banner */}
            {isPromoCampaignActive(promoCampaign) && promoCampaign && (
              <div className="rounded-2xl border border-emerald-300 dark:border-emerald-500/30 bg-gradient-to-r from-emerald-50 to-teal-50/70 dark:from-emerald-500/15 dark:to-teal-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-mono font-semibold shrink-0">
                    <Tag className="w-3 h-3" />
                    {promoCampaign.badgeText || `${promoCampaign.discountPercent}% OFF`}
                  </span>
                  <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-100 truncate">
                    {promoCampaign.title}
                  </span>
                </div>
                {promoCampaign.endsAt && (
                  <span className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 shrink-0">
                    Ends {new Date(promoCampaign.endsAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            )}

            {/* 4-Tier Pricing Cards */}
            <motion.div
              variants={staggerContainerVariants}
              initial="initial"
              animate="animate"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch pt-1"
            >
              {plans.map((plan) => {
                const isCurrent = plan.id === user.planId;
                const isPopular = plan.slug === 'pro' || plan.tierLevel === 2;
                const pricing = calculatePlanEffectivePricing(plan, promoCampaign);
                const effectiveCycleUsd =
                  billingCycle === 'yearly'
                    ? pricing.yearlyEffectiveUsd
                    : pricing.monthlyEffectiveUsd;
                const originalCycleUsd =
                  billingCycle === 'yearly'
                    ? pricing.yearlyOriginalUsd
                    : pricing.monthlyOriginalUsd;
                const activeDiscountPct =
                  billingCycle === 'yearly'
                    ? pricing.yearlyDiscountPercent
                    : pricing.monthlyDiscountPercent;
                const effectiveMonthlyEquivalent =
                  billingCycle === 'yearly'
                    ? pricing.yearlyEffectiveUsd / 12
                    : pricing.monthlyEffectiveUsd;
                const originalMonthlyEquivalent =
                  billingCycle === 'yearly'
                    ? pricing.yearlyOriginalUsd / 12
                    : pricing.monthlyOriginalUsd;
                const bdtCycleTotal =
                  effectiveCycleUsd > 0
                    ? calculateManualBdtAmount(effectiveCycleUsd, bdtRate)
                    : 0;
                const bdtMonthlyEquivalent =
                  effectiveMonthlyEquivalent > 0
                    ? calculateManualBdtAmount(effectiveMonthlyEquivalent, bdtRate)
                    : 0;
                const originalBdtMonthlyEquivalent =
                  originalMonthlyEquivalent > 0
                    ? calculateManualBdtAmount(originalMonthlyEquivalent, bdtRate)
                    : 0;

                // Volume bonus relative to standard 500,000 credits/$1 retail rate
                const baseCreditAtList = Math.max(0, plan.monthlyPriceUsd) * 500_000;
                const bonusCreditsPct =
                  baseCreditAtList > 0
                    ? Math.round(((plan.monthlyCredits - baseCreditAtList) / baseCreditAtList) * 100)
                    : 0;

                const ctaLabel = isCurrent
                  ? 'Current Plan'
                  : effectiveCycleUsd <= 0
                  ? 'Switch to Free'
                  : !hasAnyPaymentMethod
                  ? 'Payments Disabled'
                  : selectedGateway === 'manual_bkash'
                  ? 'Pay via bKash'
                  : selectedGateway === 'manual_nagad'
                  ? 'Pay via Nagad'
                  : `Checkout via ${selectedGateway.toUpperCase()}`;

                return (
                  <motion.div
                    key={plan.id}
                    variants={staggerItemVariants}
                    className={`zelora-interactive-card relative flex flex-col rounded-2xl border p-6 ${
                      isPopular
                        ? 'border-[#4F6BFF] bg-gradient-to-b from-[#4F6BFF]/[0.06] via-white to-white dark:from-[#4F6BFF]/[0.12] dark:via-[#10131C] dark:to-[#10131C] ring-1 ring-[#4F6BFF]/30 shadow-lg shadow-[#4F6BFF]/10'
                        : isCurrent
                        ? 'border-emerald-500/70 bg-white dark:bg-[#10131C] shadow-sm'
                        : 'border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] hover:border-slate-300 dark:hover:border-[#2C3550] shadow-sm'
                    }`}
                  >
                    {isPopular && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-gradient-to-r from-[#4F6BFF] to-[#6366F1] text-white text-[10px] font-bold uppercase tracking-wider shadow-sm whitespace-nowrap">
                        <Crown className="w-3 h-3" />
                        <span>Most Popular</span>
                      </div>
                    )}

                    {/* Title & Badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                          {plan.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed min-h-[2.25rem]">
                          {plan.targetAudience}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {isCurrent && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wide">
                            Active
                          </span>
                        )}
                        {activeDiscountPct > 0 && pricing.badgeText && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-semibold">
                            {pricing.badgeText}
                          </span>
                        )}
                        {bonusCreditsPct >= 10 && (
                          <span className="px-2 py-0.5 rounded-full bg-[#4F6BFF]/10 text-[#4F6BFF] text-[10px] font-mono font-semibold">
                            +{bonusCreditsPct}% Bonus
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Price Block */}
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#1B2030]">
                      {effectiveCycleUsd <= 0 ? (
                        <div className="flex items-baseline gap-2">
                          <span className="font-display text-3xl font-bold text-slate-950 dark:text-white">
                            Free
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ৳0 forever
                          </span>
                        </div>
                      ) : showBdtPrimary ? (
                        <>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <p className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums">
                              ৳{bdtMonthlyEquivalent.toLocaleString()}
                              <span className="text-xs font-normal text-slate-500">/mo</span>
                            </p>
                            {activeDiscountPct > 0 &&
                              originalBdtMonthlyEquivalent > bdtMonthlyEquivalent && (
                                <span className="font-mono text-xs line-through text-slate-400 tabular-nums">
                                  ৳{originalBdtMonthlyEquivalent.toLocaleString()}
                                </span>
                              )}
                          </div>
                          <p className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            ${formatUsdPrice(effectiveMonthlyEquivalent)} USD/mo
                            {billingCycle === 'yearly' &&
                              ` · Billed ৳${bdtCycleTotal.toLocaleString()}/yr`}
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <p className="font-display text-3xl font-bold text-slate-950 dark:text-white tabular-nums">
                              ${formatUsdPrice(effectiveMonthlyEquivalent)}
                              <span className="text-xs font-normal text-slate-500">/mo</span>
                            </p>
                            {activeDiscountPct > 0 && (
                              <span className="font-mono text-xs line-through text-slate-400 tabular-nums">
                                ${formatUsdPrice(originalMonthlyEquivalent)}/mo
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {isManualSelected || hasManualOption
                              ? `৳${bdtMonthlyEquivalent.toLocaleString()} BDT/mo`
                              : ''}
                            {billingCycle === 'yearly' &&
                              `${isManualSelected || hasManualOption ? ' · ' : ''}Billed $${formatUsdPrice(effectiveCycleUsd)}/yr`}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Key Quota Spec Chips */}
                    <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-50 dark:bg-[#0B0E17] border border-slate-200/70 dark:border-[#1B2030] p-2.5 text-center">
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Credits</p>
                        <p className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {formatCompactCredits(plan.monthlyCredits)}
                        </p>
                      </div>
                      <div className="border-x border-slate-200/80 dark:border-[#1B2030]">
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Req/Day</p>
                        <p className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {plan.dailyRequestLimit.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Max Tok</p>
                        <p className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                          {Math.round(plan.maxOutputTokens / 1024)}K
                        </p>
                      </div>
                    </div>

                    {/* Feature List */}
                    <ul className="mt-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 flex-1">
                      {plan.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-0.5 w-4 h-4 rounded-full bg-[#4F6BFF]/10 text-[#4F6BFF] inline-flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                          </span>
                          <span className="leading-snug">{f}</span>
                        </li>
                      ))}
                    </ul>

                    <button
                      type="button"
                      disabled={isCurrent || checkoutBusyId === plan.id}
                      onClick={() => handleCheckout(plan)}
                      className={`mt-5 w-full py-2.5 px-4 rounded-xl text-xs font-semibold transition-all inline-flex items-center justify-center gap-1.5 ${
                        isCurrent
                          ? 'bg-slate-100 dark:bg-[#191F30] text-slate-500 dark:text-slate-400 cursor-default'
                          : selectedGateway === 'manual_bkash' && effectiveCycleUsd > 0
                          ? 'bg-[#E2136E] hover:bg-[#C60E5F] text-white shadow-sm shadow-[#E2136E]/25'
                          : selectedGateway === 'manual_nagad' && effectiveCycleUsd > 0
                          ? 'bg-[#F15A24] hover:bg-[#D94D1B] text-white shadow-sm shadow-[#F15A24]/25'
                          : isPopular && effectiveCycleUsd > 0
                          ? 'bg-gradient-to-r from-[#4F6BFF] to-[#6366F1] hover:opacity-95 text-white shadow-md shadow-[#4F6BFF]/25'
                          : 'bg-[#4F6BFF] hover:bg-[#3E58E8] text-white shadow-sm'
                      }`}
                    >
                      {checkoutBusyId === plan.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{ctaLabel}</span>
                    </button>
                  </motion.div>
                );
              })}
            </motion.div>

            {/* Bottom Value & Guarantee Strip */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200/80 dark:border-[#1B2030] bg-white/70 dark:bg-[#10131C]/70 p-3.5 flex items-start gap-3">
                <Zap className="w-4 h-4 text-[#4F6BFF] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Smart Brain Cost-Saver
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Auto mode stretches your credits further with smart routing &amp; caching.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 dark:border-[#1B2030] bg-white/70 dark:bg-[#10131C]/70 p-3.5 flex items-start gap-3">
                <Layers className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    4 Top AI Families in 1 App
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ChatGPT, Gemini, Claude &amp; Grok plus Image &amp; Video Studios.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 dark:border-[#1B2030] bg-white/70 dark:bg-[#10131C]/70 p-3.5 flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Cancel or Switch Anytime
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Fast bKash, Nagad &amp; automated card verification with zero hidden fees.
                  </p>
                </div>
              </div>
            </div>

            <ManualPaymentModal
              open={Boolean(manualModalPlan)}
              plan={manualModalPlan}
              billingCycle={billingCycle}
              config={manualPayment}
              promoCampaign={promoCampaign}
              initialMethod={manualModalMethod}
              onClose={() => setManualModalPlan(null)}
              onSubmitted={(message) => {
                setNotice({ type: 'info', text: message });
                loadBilling();
              }}
            />
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] overflow-hidden">
            {payments.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No payment transactions recorded for your account yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1B2030] text-xs text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Method &amp; Reference</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-right">Verification Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-[#1B2030]">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {new Date(p.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {p.planName} ({p.billingCycle})
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {p.manualMeta ? (
                            <div className="space-y-0.5">
                              <span
                                className={`font-semibold ${
                                  p.manualMeta.manualMethod === 'bkash'
                                    ? 'text-[#E2136E]'
                                    : 'text-[#F15A24]'
                                }`}
                              >
                                {p.manualMeta.manualMethod === 'bkash' ? 'bKash' : 'Nagad'} (Manual)
                              </span>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                TrxID: {p.manualMeta.trxId} · From: {p.manualMeta.senderNumber}
                              </p>
                              {p.manualMeta.adminNote && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Admin note: {p.manualMeta.adminNote}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="uppercase font-mono">{p.gateway}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                          {p.manualMeta?.bdtAmount
                            ? `৳${p.manualMeta.bdtAmount.toLocaleString()} BDT ($${p.amountUsd.toFixed(2)})`
                            : formatPaymentAmount(p.amountUsd, p.currency)}
                        </td>
                        <td className="py-3 px-4 text-right text-xs font-mono whitespace-nowrap">
                          <span
                            className={
                              p.status === 'verified'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : p.status === 'pending'
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : p.status === 'failed'
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {p.status === 'pending'
                              ? 'Pending Review'
                              : p.status === 'verified'
                              ? 'Verified'
                              : p.status === 'failed'
                              ? 'Rejected'
                              : p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ===================== SETTINGS & PROFILE VIEW ===================== */
export function SettingsProfileView({
  tab,
  user,
  models,
  theme,
  themePreference = 'system',
  onToggleTheme,
  onChangeThemePreference,
  onUserUpdated,
  onAccountDeleted,
  onOpenLegal,
}: {
  tab: 'settings' | 'profile';
  user: UserProfile;
  models: AIModelRecord[];
  theme: 'dark' | 'light';
  themePreference?: 'system' | 'light' | 'dark';
  onToggleTheme: () => void;
  onChangeThemePreference?: (preference: 'system' | 'light' | 'dark') => void;
  onUserUpdated: (u: UserProfile) => void;
  onAccountDeleted?: () => void;
  onOpenLegal?: (doc: LegalDocType) => void;
}) {
  const [name, setName] = useState(user.name);
  const [defaultModelId, setDefaultModelId] = useState(user.defaultModelId);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(user.name);
    setDefaultModelId(user.defaultModelId);
  }, [user.name, user.defaultModelId]);

  const initials = user.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  const handleExportData = async () => {
    setExporting(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = await api.exportAccountData();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sostaai-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedback('Your workspace data export has been downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export account data.');
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim() !== 'DELETE') {
      setError('Type DELETE in all caps to confirm permanent account deletion.');
      return;
    }
    setDeleting(true);
    setError(null);
    setFeedback(null);
    try {
      await api.deleteAccount();
      onAccountDeleted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.updateProfile({ name, defaultModelId });
      onUserUpdated(res.user);
      setFeedback('Preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.changePassword({
        ...(user.hasPassword !== false ? { currentPassword } : {}),
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      if (res.user) {
        onUserUpdated(res.user);
      } else if (user.hasPassword === false) {
        onUserUpdated({ ...user, hasPassword: true });
      }
      setFeedback(user.hasPassword === false ? 'Account password set securely.' : 'Password updated securely.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-6 py-5 sm:py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="pb-5 border-b border-slate-200 dark:border-[#1B2030]">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            {tab === 'profile' ? 'Profile & Security' : 'Workspace Settings'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {tab === 'profile'
              ? 'Update your account identity and password.'
              : 'Configure appearance, default AI model, and workspace preferences.'}
          </p>
        </div>

        {feedback && (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            {feedback}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'settings' ? (
          <>
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Interface Theme
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {themePreference === 'system'
                    ? `Auto (follows system · currently ${theme === 'dark' ? 'Dark' : 'Light'}).`
                    : `Manual (${theme === 'dark' ? 'Dark' : 'Light'} mode).`}
                </p>
              </div>
              {onChangeThemePreference ? (
                <div
                  role="group"
                  aria-label="Interface theme preference"
                  className="inline-flex items-center p-1 rounded-lg border border-slate-200 dark:border-[#242B3E] bg-slate-100 dark:bg-[#171C2C]"
                >
                  {(['system', 'light', 'dark'] as const).map((mode) => {
                    const active = themePreference === mode;
                    const label = mode === 'system' ? 'Auto' : mode === 'light' ? 'Light' : 'Dark';
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onChangeThemePreference(mode)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                          active
                            ? 'bg-white dark:bg-[#0B0E17] text-slate-950 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-[#242B3E] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#171C2C]"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>Switch to {theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 space-y-4"
            >
              <div>
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Default Model for New Chats
                </span>
                <ModelSelectorDropdown
                  models={models.filter((m) => isChatCapableModel(m))}
                  selectedModelId={defaultModelId}
                  onSelectModel={setDefaultModelId}
                  variant="field"
                  label="Default Model for New Chats"
                  emptyText="No active chat models"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#4F6BFF] hover:bg-[#3E58E8]"
              >
                Save Preferences
              </button>
            </form>

            <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Mobile &amp; Desktop App (PWA)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Install directly to your phone home screen or desktop for full-screen standalone launch and quick shortcuts.
                </p>
              </div>
              <div className="sm:w-44 shrink-0">
                <PWAInstallButton />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6">
              <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white mb-3">
                Keyboard Shortcuts
              </h2>
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1B2030]">
                  <span>Send message</span>
                  <kbd className="font-mono text-slate-800 dark:text-slate-200">Enter</kbd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1B2030]">
                  <span>Insert new line in composer</span>
                  <kbd className="font-mono text-slate-800 dark:text-slate-200">Shift + Enter</kbd>
                </div>
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-[#1B2030]">
                  <span>Search conversations</span>
                  <kbd className="font-mono text-slate-800 dark:text-slate-200">Cmd / Ctrl + K</kbd>
                </div>
                <div className="flex items-center justify-between py-1.5">
                  <span>Close modals, menus &amp; voice mode</span>
                  <kbd className="font-mono text-slate-800 dark:text-slate-200">Esc</kbd>
                </div>
              </div>
            </div>

            {onOpenLegal && (
              <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                    Legal &amp; Policies
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Review how your data and account are protected.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => onOpenLegal('privacy')}
                    className="text-[#4F6BFF] hover:underline"
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('terms')}
                    className="text-[#4F6BFF] hover:underline"
                  >
                    Terms of Service
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLegal('refund')}
                    className="text-[#4F6BFF] hover:underline"
                  >
                    Refund Policy
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <form
              onSubmit={handleSaveProfile}
              className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 space-y-5"
            >
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#0D0D0D] dark:bg-white text-white dark:text-[#0D0D0D] flex items-center justify-center font-display font-bold text-lg select-none">
                  {initials}
                </div>
                <div>
                  <p className="font-display font-semibold text-slate-950 dark:text-white">
                    {user.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {user.email} · Role: {user.role} · Plan: {user.planName}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#0B0E17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#4F6BFF] hover:bg-[#3E58E8]"
              >
                Update Profile
              </button>
            </form>

            <form
              onSubmit={handlePasswordChange}
              className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {user.hasPassword === false ? 'Set Account Password' : 'Change Password'}
                </h2>
                {user.hasPassword === false && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    You signed in with Google or OTP. Set a password if you also want to sign in with your email or phone and password.
                  </p>
                )}
              </div>
              {user.hasPassword !== false && (
                <div>
                  <label
                    htmlFor="cur-pw"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Current Password
                  </label>
                  <input
                    id="cur-pw"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#0B0E17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              <div>
                <label
                  htmlFor="new-pw"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  New Password (min 8 characters)
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#0B0E17] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#4F6BFF] hover:bg-[#3E58E8]"
              >
                {user.hasPassword === false ? 'Set Password' : 'Update Password'}
              </button>
            </form>

            {/* Data Export */}
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  Export Your Data
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Download a JSON copy of your profile, projects, conversations, and credit history.
                </p>
              </div>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExportData()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-[#242B3E] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#171C2C] disabled:opacity-50"
              >
                {exporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Export Data (JSON)</span>
              </button>
            </div>

            {/* Danger Zone: Delete Account */}
            <form
              onSubmit={handleDeleteAccount}
              className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/40 dark:bg-red-500/5 p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-sm font-semibold text-red-700 dark:text-red-400">
                  Delete Account
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  Permanently remove your account, conversations, and workspace data. Type{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">DELETE</span>{' '}
                  below to confirm.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="delete-account-confirm" className="sr-only">
                  Type DELETE to confirm account deletion
                </label>
                <input
                  id="delete-account-confirm"
                  type="text"
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  placeholder="Type DELETE"
                  className="w-44 rounded-lg border border-red-300 dark:border-red-500/40 bg-white dark:bg-[#0B0E17] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={deleting || deleteConfirm.trim() !== 'DELETE'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 transition-colors"
                >
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Permanently Delete Account</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
