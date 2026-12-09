import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { modalBackdropVariants, modalDialogVariants } from '../lib/motionConfig';

interface PWAInstallButtonProps {
  siteName?: string;
  compact?: boolean;
}

export function PWAInstallButton({ siteName = 'SostaAI', compact = false }: PWAInstallButtonProps) {
  const { isInstalled, isIOS, isAndroid, installAction, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically suppress once running as an installed standalone PWA
  if (isInstalled || installAction === 'hidden') {
    return null;
  }

  const handleClick = () => {
    setShowGuide(true);
  };

  const handleNativeInstall = async () => {
    const accepted = await install();
    if (accepted) {
      setShowGuide(false);
    }
  };

  const modalContent = (
    <AnimatePresence>
      {showGuide && (
        <motion.div
          key="pwa-guide-backdrop"
          variants={modalBackdropVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
        >
          <motion.div
            key="pwa-guide-panel"
            variants={modalDialogVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="w-full max-w-sm rounded-2xl border border-[#E5E5E5] dark:border-[#2E3444] bg-white dark:bg-[#171A23] p-6 shadow-2xl text-[#0D0D0D] dark:text-[#ECECEC]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/sostaai-logo.png"
                  alt={`${siteName} icon`}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-[20%] shrink-0 shadow-sm object-cover"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-base font-bold text-[#0D0D0D] dark:text-white"
                  >
                    Get {siteName} App
                  </h3>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A1A1AA]">
                    Android TWA APK (60–120Hz) &amp; PWA
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-lg text-[#6B6B6B] hover:bg-[#F3F3F3] dark:hover:bg-[#242836] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-5 space-y-3 text-xs leading-relaxed text-[#3F3F46] dark:text-[#D4D4D8]">
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#1E2230]">
                  <Share className="w-4 h-4 text-[#4F6BFF] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#0D0D0D] dark:text-white">1.</strong> Open this link
                    in <strong>Safari</strong> and tap the <strong>Share</strong> button at the
                    bottom toolbar.
                  </p>
                </div>
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#1E2230]">
                  <Smartphone className="w-4 h-4 text-[#4F6BFF] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#0D0D0D] dark:text-white">2.</strong> Scroll down
                    and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-3 text-xs leading-relaxed text-[#3F3F46] dark:text-[#D4D4D8]">
                <a
                  href="/api/android-apk"
                  download="SostaAI-Android.apk"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#4F6BFF] hover:bg-[#3F5AF0] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Download Android APK (v1.0.0)</span>
                </a>

                {installAction === 'native-prompt' && (
                  <button
                    type="button"
                    onClick={() => void handleNativeInstall()}
                    className="w-full py-2.5 px-4 rounded-xl border border-[#DCDCDC] dark:border-[#343B4D] bg-white dark:bg-[#1E2230] hover:bg-[#F7F8FA] dark:hover:bg-[#252A3B] text-[#0D0D0D] dark:text-white text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Smartphone className="w-4 h-4 shrink-0 text-[#4F6BFF]" />
                    <span>Instant Install (Chrome PWA)</span>
                  </button>
                )}

                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#1E2230]">
                  <Smartphone className="w-4 h-4 text-[#4F6BFF] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#0D0D0D] dark:text-white">APK Install:</strong>{' '}
                    Download <code className="font-mono text-[11px]">SostaAI-Android.apk</code>{' '}
                    (~1 MB), tap the file on your Android phone, and allow install from browser.
                  </p>
                </div>

                {!isAndroid && (
                  <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F8FA] dark:bg-[#1E2230]">
                    <MoreVertical className="w-4 h-4 text-[#4F6BFF] shrink-0 mt-0.5" />
                    <p>
                      <strong className="text-[#0D0D0D] dark:text-white">Chrome / Desktop:</strong>{' '}
                      You can also install directly from the browser address bar or{' '}
                      <strong>⋮ menu → Install app</strong>.
                    </p>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 rounded-full bg-[#0D0D0D] text-white dark:bg-white dark:text-[#0D0D0D] text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-full border border-[#DCDCDC] dark:border-[#3A3A3A] bg-white dark:bg-[#212121] hover:bg-[#F3F3F3] dark:hover:bg-[#2A2A2A] text-xs font-medium text-[#0D0D0D] dark:text-white transition-colors whitespace-nowrap'
            : 'w-full py-2 px-4 rounded-full border border-[#DCDCDC] dark:border-[#3A3A3A] bg-white dark:bg-[#212121] hover:bg-[#F3F3F3] dark:hover:bg-[#2A2A2A] text-[13px] font-medium text-[#0D0D0D] dark:text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#4F6BFF]" />
        <span>{compact ? 'Get App' : isIOS ? 'Install on iPhone' : 'Download Android App'}</span>
      </button>

      {typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null}
    </>
  );
}
