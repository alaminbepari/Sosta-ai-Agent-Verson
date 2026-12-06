import { ArrowLeft, FileText, ShieldCheck, ReceiptText } from 'lucide-react';

export type LegalDocType = 'privacy' | 'terms' | 'refund';

interface LegalPageViewProps {
  doc: LegalDocType;
  siteName: string;
  supportEmail: string;
  onSelectDoc: (doc: LegalDocType) => void;
  onBack: () => void;
}

const LEGAL_TABS: Array<{ id: LegalDocType; label: string }> = [
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Service' },
  { id: 'refund', label: 'Refund Policy' },
];

export function LegalPageView({
  doc,
  siteName,
  supportEmail,
  onSelectDoc,
  onBack,
}: LegalPageViewProps) {
  const effectiveDate = 'November 30, 2026';

  return (
    <div className="min-h-screen bg-[#F9F9F9] dark:bg-[#171717] text-[#0D0D0D] dark:text-[#ECECEC]">
      <header className="sticky top-0 z-20 border-b border-[#E5E5E5] dark:border-[#2C2C2C] bg-white/90 dark:bg-[#1E1E1E]/90 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-5 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#404040] dark:text-[#D4D4D8] hover:text-[#0D0D0D] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {siteName}</span>
          </button>

          <nav aria-label="Legal documents" className="flex items-center gap-1">
            {LEGAL_TABS.map((t) => {
              const active = t.id === doc;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectDoc(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#0D0D0D] text-white dark:bg-white dark:text-[#0D0D0D]'
                      : 'text-[#5C5C5C] dark:text-[#A1A1AA] hover:bg-[#EFEFEF] dark:hover:bg-[#2A2A2A]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-10">
        <article className="rounded-2xl border border-[#E5E5E5] dark:border-[#2E2E2E] bg-white dark:bg-[#212121] p-7 sm:p-10 shadow-sm space-y-6">
          {doc === 'privacy' && (
            <>
              <div className="flex items-center gap-3 pb-4 border-b border-[#EFEFEF] dark:border-[#2E2E2E]">
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] dark:bg-[#2A2A2A] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-[#0D0D0D] dark:text-white" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Privacy Policy</h1>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#9A9AA2]">
                    Last updated: {effectiveDate} · {siteName}
                  </p>
                </div>
              </div>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  1. Information We Collect
                </h2>
                <p>
                  When you create an account or use {siteName}, we collect only the information
                  needed to operate your workspace: your display name, email address or phone
                  number, authentication session identifiers, conversations, uploaded file excerpts,
                  and credit usage records.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  2. How We Use Your Data
                </h2>
                <p>
                  Your prompts and attachments are forwarded securely through our server to the AI
                  model provider you select solely to generate your response. We never expose your
                  API keys or sell your personal data to third parties.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  3. Security, Data Export &amp; Account Deletion
                </h2>
                <p>
                  Passwords and verification codes are stored using salted cryptographic hashes, and
                  sessions are protected with HttpOnly cookies. You can export a full JSON copy of
                  your workspace data or permanently delete your account at any time from Profile &amp;
                  Security settings, or by emailing{' '}
                  <span className="font-medium text-[#0D0D0D] dark:text-white">{supportEmail}</span>.
                </p>
              </section>
            </>
          )}

          {doc === 'terms' && (
            <>
              <div className="flex items-center gap-3 pb-4 border-b border-[#EFEFEF] dark:border-[#2E2E2E]">
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] dark:bg-[#2A2A2A] flex items-center justify-center">
                  <FileText className="w-5 h-5 text-[#0D0D0D] dark:text-white" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Terms of Service</h1>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#9A9AA2]">
                    Last updated: {effectiveDate} · {siteName}
                  </p>
                </div>
              </div>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  1. Acceptable Use
                </h2>
                <p>
                  You are responsible for the prompts, documents, images, and outputs you generate
                  on {siteName}. You agree not to abuse rate limits, attempt unauthorized access, or
                  use the service for unlawful or harmful activity.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  2. AI Output Accuracy
                </h2>
                <p>
                  Responses generated by multi-model AI systems may occasionally contain
                  inaccuracies. Always review critical legal, medical, financial, or production code
                  outputs before relying on them.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  3. Accounts, Plans &amp; Credits
                </h2>
                <p>
                  Free guest sessions are limited to trial chat usage. Signed-in accounts receive
                  monthly credit allowances according to their active plan. Questions regarding
                  these terms can be sent to{' '}
                  <span className="font-medium text-[#0D0D0D] dark:text-white">{supportEmail}</span>.
                </p>
              </section>
            </>
          )}

          {doc === 'refund' && (
            <>
              <div className="flex items-center gap-3 pb-4 border-b border-[#EFEFEF] dark:border-[#2E2E2E]">
                <div className="w-10 h-10 rounded-xl bg-[#F4F4F5] dark:bg-[#2A2A2A] flex items-center justify-center">
                  <ReceiptText className="w-5 h-5 text-[#0D0D0D] dark:text-white" />
                </div>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Refund Policy</h1>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#9A9AA2]">
                    Last updated: {effectiveDate} · {siteName}
                  </p>
                </div>
              </div>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  1. Subscription Cancellation
                </h2>
                <p>
                  You may cancel an active paid subscription at any time from Subscription &amp;
                  Billing settings to prevent future renewals.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-[#3D3D3D] dark:text-[#D4D4D8]">
                <h2 className="font-display text-base font-semibold text-[#0D0D0D] dark:text-white">
                  2. Refund Eligibility
                </h2>
                <p>
                  If you experience a duplicate charge, technical billing failure, or request a
                  refund within 7 days of initial purchase with minimal credit consumption, contact{' '}
                  <span className="font-medium text-[#0D0D0D] dark:text-white">{supportEmail}</span>{' '}
                  with your payment reference ID. Verified refunds are processed back to the
                  original payment method within 5–10 business days.
                </p>
              </section>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
