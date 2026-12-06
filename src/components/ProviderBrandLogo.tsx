import { useId } from 'react';
import { Sparkles } from 'lucide-react';
import type { AIProviderFamilyId } from '../lib/providerFamilyUtils';

interface ProviderBrandLogoProps {
  family: AIProviderFamilyId;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Renders the recognizable official brand mark for ChatGPT (OpenAI),
 * Gemini (Google), Claude (Anthropic), and the Free Model suite.
 */
export function ProviderBrandLogo({
  family,
  size = 'md',
  className = '',
}: ProviderBrandLogoProps) {
  const gradId = useId();
  const dim = size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]';

  if (family === 'chatgpt') {
    // Official OpenAI geometric blossom mark
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={`${dim} shrink-0 text-[#10A37F] ${className}`}
      >
        <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
      </svg>
    );
  }

  if (family === 'gemini') {
    // Official Google Gemini 4-point sparkle mark
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${dim} shrink-0 ${className}`}
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4285F4" />
            <stop offset="50%" stopColor="#9B72CB" />
            <stop offset="100%" stopColor="#D96570" />
          </linearGradient>
        </defs>
        <path
          d="M12 1.5C12.35 6.85 16.65 11.15 22 11.5C16.65 11.85 12.35 16.15 12 21.5C11.65 16.15 7.35 11.85 2 11.5C7.35 11.15 11.65 6.85 12 1.5Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    );
  }

  if (family === 'claude') {
    // Official Anthropic Claude warm terracotta starburst mark
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className={`${dim} shrink-0 text-[#D97757] ${className}`}
      >
        <path d="M12 1.75c.62 0 1.12.5 1.12 1.12v5.36l3.79-3.79a1.12 1.12 0 1 1 1.58 1.58l-3.79 3.79h5.36a1.12 1.12 0 1 1 0 2.24h-5.36l3.79 3.79a1.12 1.12 0 1 1-1.58 1.58l-3.79-3.79v5.36a1.12 1.12 0 1 1-2.24 0v-5.36l-3.79 3.79a1.12 1.12 0 1 1-1.58-1.58l3.79-3.79H3.94a1.12 1.12 0 1 1 0-2.24h5.36L5.51 6.02a1.12 1.12 0 1 1 1.58-1.58l3.79 3.79V2.87c0-.62.5-1.12 1.12-1.12Z" />
      </svg>
    );
  }

  // Default: Free Model (OpenRouter zero-cost suite)
  return (
    <Sparkles
      aria-hidden="true"
      className={`${dim} shrink-0 text-[#10B981] ${className}`}
    />
  );
}
