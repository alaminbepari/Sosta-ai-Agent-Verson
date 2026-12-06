import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  BillingCycle,
  ManualPaymentConfig,
  ManualPaymentMethod,
  PromoCampaignConfig,
  SubscriptionPlanRecord,
} from '../../shared/types';
import { calculatePlanEffectivePricing, formatUsdPrice } from '../../shared/billingLogic';
import {
  calculateManualBdtAmount,
  getManualTransferActionLabel,
  isManualMethodReady,
  normalizeTrxId,
  validateBdMobileNumber,
  validateTrxId,
} from '../../shared/manualPaymentLogic';
import { api } from '../lib/api';
import { modalBackdropVariants, modalDialogVariants } from '../lib/motionConfig';

interface ManualPaymentModalProps {
  open: boolean;
  plan: SubscriptionPlanRecord | null;
  billingCycle: BillingCycle;
  config: ManualPaymentConfig | null;
  promoCampaign?: PromoCampaignConfig | null;
  initialMethod?: ManualPaymentMethod;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

export function ManualPaymentModal({
  open,
  plan,
  billingCycle,
  config,
  promoCampaign = null,
  initialMethod = 'bkash',
  onClose,
  onSubmitted,
}: ManualPaymentModalProps) {
  const [method, setMethod] = useState<ManualPaymentMethod>(initialMethod);
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [note, setNote] = useState('');
  const [copiedField, setCopiedField] = useState<'number' | 'amount' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setCopiedField(null);
    if (config) {
      if (isManualMethodReady(config, initialMethod)) {
        setMethod(initialMethod);
      } else if (isManualMethodReady(config, 'bkash')) {
        setMethod('bkash');
      } else if (isManualMethodReady(config, 'nagad')) {
        setMethod('nagad');
      } else {
        setMethod(initialMethod);
      }
    }
  }, [open, initialMethod, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  if (typeof document === 'undefined') return null;

  const pricing = plan ? calculatePlanEffectivePricing(plan, promoCampaign) : null;
  const originalUsd = pricing
    ? billingCycle === 'yearly'
      ? pricing.yearlyOriginalUsd
      : pricing.monthlyOriginalUsd
    : 0;
  const amountUsd = pricing
    ? billingCycle === 'yearly'
      ? pricing.yearlyEffectiveUsd
      : pricing.monthlyEffectiveUsd
    : 0;
  const appliedDiscountPercent = pricing
    ? billingCycle === 'yearly'
      ? pricing.yearlyDiscountPercent
      : pricing.monthlyDiscountPercent
    : 0;
  const bdtRate = config?.bdtRate ?? 120;
  const originalBdtAmount = originalUsd > 0 ? calculateManualBdtAmount(originalUsd, bdtRate) : 0;
  const bdtAmount = calculateManualBdtAmount(amountUsd, bdtRate);

  const isBkash = method === 'bkash';
  const methodLabel = isBkash ? 'bKash' : 'Nagad';
  const receiverNumber = isBkash ? config?.bkashNumber || '' : config?.nagadNumber || '';
  const accountType = isBkash
    ? config?.bkashAccountType || 'personal'
    : config?.nagadAccountType || 'personal';
  const transferAction = getManualTransferActionLabel(accountType);
  const methodReady = isManualMethodReady(config, method);

  const handleCopy = async (text: string, field: 'number' | 'amount') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!plan || submitting) return;
    setError(null);

    if (!methodReady) {
      setError(`${methodLabel} receiver number is not configured yet by the admin.`);
      return;
    }

    const senderCheck = validateBdMobileNumber(senderNumber);
    if (!senderCheck.valid || !senderCheck.normalized) {
      setError(senderCheck.error || 'Enter a valid Bangladeshi mobile number.');
      return;
    }

    const trxCheck = validateTrxId(trxId);
    if (!trxCheck.valid || !trxCheck.normalized) {
      setError(trxCheck.error || 'Enter a valid Transaction ID.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitManualPayment({
        planId: plan.id,
        billingCycle,
        method,
        senderNumber: senderCheck.normalized,
        trxId: trxCheck.normalized,
        note: note.trim() || undefined,
      });
      setSenderNumber('');
      setTrxId('');
      setNote('');
      onSubmitted(res.message);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment verification.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && plan && (
        <motion.div
          key="manual-payment-backdrop"
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={() => {
            if (!submitting) onClose();
          }}
          className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            key="manual-payment-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-pay-modal-title"
            variants={modalDialogVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-[#242B3E] bg-white dark:bg-[#111521] shadow-2xl"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#1E2436] bg-white/95 dark:bg-[#111521]/95 backdrop-blur-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${
                    isBkash ? 'bg-[#E2136E]' : 'bg-[#F15A24]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="manual-pay-modal-title"
                    className="font-display text-base font-bold text-slate-950 dark:text-white truncate"
                  >
                    Manual bKash / Nagad Payment
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {plan.name} Plan ({billingCycle === 'yearly' ? 'Yearly' : 'Monthly'}) ·{' '}
                    {plan.monthlyCredits.toLocaleString()} credits/mo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                aria-label="Close payment modal"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C2233] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Method Tabs */}
              <div
                role="tablist"
                aria-label="Select mobile wallet"
                className="grid grid-cols-2 gap-2.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'bkash'}
                  onClick={() => {
                    setMethod('bkash');
                    setError(null);
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    method === 'bkash'
                      ? 'border-[#E2136E] bg-[#E2136E]/8 dark:bg-[#E2136E]/15'
                      : 'border-slate-200 dark:border-[#242B3E] hover:border-slate-300 dark:hover:border-[#333D57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#E2136E]">bKash</span>
                    <span
                      className={`text-[10px] font-mono ${
                        isManualMethodReady(config, 'bkash')
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isManualMethodReady(config, 'bkash') ? 'Active' : 'Not set'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {getManualTransferActionLabel(config?.bkashAccountType || 'personal')}
                  </p>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'nagad'}
                  onClick={() => {
                    setMethod('nagad');
                    setError(null);
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                    method === 'nagad'
                      ? 'border-[#F15A24] bg-[#F15A24]/8 dark:bg-[#F15A24]/15'
                      : 'border-slate-200 dark:border-[#242B3E] hover:border-slate-300 dark:hover:border-[#333D57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#F15A24]">Nagad</span>
                    <span
                      className={`text-[10px] font-mono ${
                        isManualMethodReady(config, 'nagad')
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {isManualMethodReady(config, 'nagad') ? 'Active' : 'Not set'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {getManualTransferActionLabel(config?.nagadAccountType || 'personal')}
                  </p>
                </button>
              </div>

              {/* Payable Summary & Receiver Number Card */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  isBkash
                    ? 'border-[#E2136E]/25 bg-[#E2136E]/[0.03] dark:bg-[#E2136E]/[0.08]'
                    : 'border-[#F15A24]/25 bg-[#F15A24]/[0.03] dark:bg-[#F15A24]/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-[11px] uppercase tracking-wider font-medium text-slate-500 dark:text-slate-400">
                        Total Payable Amount
                      </p>
                      {appliedDiscountPercent > 0 && pricing?.badgeText && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono font-semibold">
                          {pricing.badgeText}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                      ৳{bdtAmount.toLocaleString()}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        BDT (${formatUsdPrice(amountUsd)})
                      </span>
                      {appliedDiscountPercent > 0 && originalBdtAmount > bdtAmount && (
                        <span className="ml-2 text-xs font-normal line-through text-slate-400">
                          ৳{originalBdtAmount.toLocaleString()} (${formatUsdPrice(originalUsd)})
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(String(bdtAmount), 'amount')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A334B] bg-white dark:bg-[#141928] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2235]"
                  >
                    {copiedField === 'amount' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy ৳</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-200/80 dark:border-[#242B3E] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {methodLabel} {accountType.charAt(0).toUpperCase() + accountType.slice(1)}{' '}
                      Number ({transferAction})
                    </p>
                    {methodReady ? (
                      <p className="mt-0.5 font-mono text-lg font-bold tracking-wide text-slate-950 dark:text-white tabular-nums">
                        {receiverNumber}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                        Receiver number not configured yet. Admin can add it in Admin Panel →
                        Financials.
                      </p>
                    )}
                  </div>
                  {methodReady && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(receiverNumber, 'number')}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white shrink-0 transition-colors ${
                        isBkash
                          ? 'bg-[#E2136E] hover:bg-[#C60E5F]'
                          : 'bg-[#F15A24] hover:bg-[#D94D1B]'
                      }`}
                    >
                      {copiedField === 'number' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Number</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <ol className="pt-2 border-t border-slate-200/70 dark:border-[#242B3E] space-y-1 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
                  <li>
                    Open your <strong>{methodLabel} App</strong> and select{' '}
                    <strong>{transferAction}</strong>.
                  </li>
                  <li>
                    Send exactly <strong>৳{bdtAmount.toLocaleString()} BDT</strong> to{' '}
                    <span className="font-mono font-semibold">
                      {methodReady ? receiverNumber : `the ${methodLabel} number above`}
                    </span>
                    .
                  </li>
                  <li>
                    Copy the <strong>Transaction ID (TrxID)</strong> from the confirmation SMS and
                    submit it below.
                  </li>
                </ol>
                {config?.instructions && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {config.instructions}
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Submission Form */}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="manual-pay-sender"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Your {methodLabel} Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="manual-pay-sender"
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="017XXXXXXXX"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    disabled={!methodReady || submitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2A334B] bg-white dark:bg-[#0B0E17] px-3.5 py-2.5 text-sm font-mono text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/40 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-pay-trxid"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    {methodLabel} Transaction ID (TrxID) <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="manual-pay-trxid"
                    type="text"
                    required
                    placeholder="e.g. 8N7A5K2P9Q"
                    value={trxId}
                    onChange={(e) => setTrxId(normalizeTrxId(e.target.value))}
                    disabled={!methodReady || submitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2A334B] bg-white dark:bg-[#0B0E17] px-3.5 py-2.5 text-sm font-mono uppercase text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/40 disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-pay-note"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Reference / Note (Optional)
                  </label>
                  <input
                    id="manual-pay-note"
                    type="text"
                    maxLength={200}
                    placeholder="Optional note for admin"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    disabled={!methodReady || submitting}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2A334B] bg-white dark:bg-[#0B0E17] px-3.5 py-2 text-xs text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/40 disabled:opacity-50"
                  />
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    Verified manually by admin. Duplicate Transaction IDs are automatically blocked.
                  </span>
                </div>

                <div className="pt-1 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-[#2A334B] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#192033]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!methodReady || submitting}
                    className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
                      isBkash
                        ? 'bg-[#E2136E] hover:bg-[#C60E5F]'
                        : 'bg-[#F15A24] hover:bg-[#D94D1B]'
                    }`}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Submitting…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Submit {methodLabel} Payment</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
