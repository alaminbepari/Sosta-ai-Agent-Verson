import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Plus, RefreshCw, Search } from 'lucide-react';
import { api } from '../lib/api';
import { ProviderBrandLogo } from './ProviderBrandLogo';

export type LiveModelSuggestionItem = Awaited<
  ReturnType<typeof api.adminLiveModelCatalog>
>['models'][number];

interface AdminLiveModelPickerProps {
  externalQuery?: string;
  selectedModelKey: string;
  addingModelKey: string | null;
  onSelectSuggestion: (item: LiveModelSuggestionItem) => void;
  onQuickAddSuggestion: (item: LiveModelSuggestionItem) => void;
}

const QUICK_VENDOR_QUERIES: ReadonlyArray<{ label: string; query: string }> = [
  { label: 'Popular', query: '' },
  { label: 'DeepSeek', query: 'deepseek' },
  { label: 'Meta Llama', query: 'llama' },
  { label: 'Qwen', query: 'qwen' },
  { label: 'Mistral', query: 'mistral' },
  { label: 'OpenAI', query: 'openai/' },
  { label: 'Claude', query: 'anthropic/' },
  { label: 'Gemini', query: 'google/gemini' },
  { label: 'Grok', query: 'x-ai/' },
  { label: 'Perplexity', query: 'perplexity' },
  { label: 'Kimi', query: 'moonshot' },
];

function formatCompactContext(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, '')}M ctx`;
  }
  return `${Math.round(tokens / 1000)}K ctx`;
}

function formatUsdRate(val: number): string {
  if (val <= 0) return '$0';
  if (val < 0.01) return `$${val.toFixed(4)}`;
  if (val < 1) return `$${val.toFixed(2)}`;
  return `$${val.toFixed(2).replace(/\.00$/, '')}`;
}

export function AdminLiveModelPicker({
  externalQuery,
  selectedModelKey,
  addingModelKey,
  onSelectSuggestion,
  onQuickAddSuggestion,
}: AdminLiveModelPickerProps) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<LiveModelSuggestionItem[]>([]);
  const [totalLiveCount, setTotalLiveCount] = useState<number>(0);
  const [source, setSource] = useState<'live' | 'cache' | 'fallback'>('live');
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const effectiveQuery = query;

  const fetchSuggestions = useCallback(async (searchText: string, refresh = false) => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await api.adminLiveModelCatalog({
        q: searchText.trim() || undefined,
        limit: 24,
        refresh,
      });
      setItems(res.models);
      setTotalLiveCount(res.totalLiveCount);
      setSource(res.source);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Failed to load live OpenRouter models.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Sync external typing from Provider Model ID input if search input is empty
  useEffect(() => {
    if (typeof externalQuery === 'string' && externalQuery.trim().length >= 2 && !query.trim()) {
      const timer = setTimeout(() => {
        void fetchSuggestions(externalQuery.trim(), false);
      }, 240);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [externalQuery, query, fetchSuggestions]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchSuggestions(effectiveQuery, false);
    }, 200);
    return () => clearTimeout(timer);
  }, [effectiveQuery, fetchSuggestions]);

  return (
    <div
      data-testid="admin-live-model-picker"
      className="rounded-xl border border-slate-200 dark:border-[#242B3E] bg-slate-50/70 dark:bg-[#0B0E17] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Live AI Model Suggestions (OpenRouter)
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Select any model to auto-fill pricing &amp; specs, or click Add to publish it and auto-add its provider immediately.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {totalLiveCount > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {totalLiveCount} {source === 'fallback' ? 'presets' : 'live models'}
            </span>
          )}
          <button
            type="button"
            onClick={() => void fetchSuggestions(effectiveQuery, true)}
            disabled={loading}
            aria-label="Refresh live OpenRouter model list"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#131826] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2236] disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Live Search Input */}
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          data-testid="live-model-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search live models (e.g. deepseek, llama, qwen, claude, gpt, flux)..."
          aria-label="Search live AI models"
          className="w-full h-9 pl-8 pr-9 rounded-lg border border-slate-300 dark:border-[#242B3E] bg-white dark:bg-[#10131C] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#4F6BFF]/40"
        />
        {loading && (
          <Loader2 className="w-3.5 h-3.5 text-[#4F6BFF] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {/* Quick Vendor Filters */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {QUICK_VENDOR_QUERIES.map((preset) => {
          const isActive = query.trim().toLowerCase() === preset.query.toLowerCase();
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => setQuery(preset.query)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                isActive
                  ? 'bg-[#4F6BFF] text-white border-[#4F6BFF]'
                  : 'bg-white dark:bg-[#131826] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#242B3E] hover:bg-slate-100 dark:hover:bg-[#1A2033]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {fetchError && (
        <p className="text-[11px] text-red-600 dark:text-red-400">{fetchError}</p>
      )}

      {/* Live Suggestions List */}
      <div
        data-testid="live-model-suggestions-list"
        className="max-h-64 overflow-y-auto divide-y divide-slate-200/80 dark:divide-[#1E2436] rounded-lg border border-slate-200 dark:border-[#1E2436] bg-white dark:bg-[#10131C]"
      >
        {items.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500">
            {loading ? 'Fetching live models from OpenRouter...' : 'No matching models found. Try another keyword.'}
          </div>
        ) : (
          items.map((item) => {
            const isSelected = selectedModelKey.trim().toLowerCase() === item.modelKey.toLowerCase();
            const isQuickAdding = addingModelKey === item.modelKey;

            return (
              <div
                key={item.modelKey}
                className={`px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                  isSelected
                    ? 'bg-[#4F6BFF]/[0.08] dark:bg-[#4F6BFF]/[0.14]'
                    : 'hover:bg-slate-50 dark:hover:bg-[#151A28]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSuggestion(item)}
                  className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="mt-0.5 w-7 h-7 rounded-lg bg-slate-100 dark:bg-[#171C2C] border border-slate-200 dark:border-[#242B3E] inline-flex items-center justify-center shrink-0">
                    <ProviderBrandLogo family={item.vendorFamilyId} size="sm" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.displayName}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        · {item.vendorFamilyLabel}
                        {!item.providerFamilyExists ? ' (Auto-adds provider)' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.modelKey}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                      {item.isFreeOnOpenRouter
                        ? 'Free'
                        : `${formatUsdRate(item.providerInputCostPer1m)} in / ${formatUsdRate(item.providerOutputCostPer1m)} out per 1M`}{' '}
                      · {formatCompactContext(item.maxInputTokens)} · Tier {item.minPlanTier}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  {item.alreadyAdded ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Check className="w-3.5 h-3.5" />
                      <span>Added</span>
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onSelectSuggestion(item)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#242B3E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1B2236] whitespace-nowrap"
                      >
                        {isSelected ? 'Selected' : 'Select'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(addingModelKey)}
                        onClick={() => onQuickAddSuggestion(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#4F6BFF] hover:bg-[#3E58E8] text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        {isQuickAdding ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Plus className="w-3 h-3" />
                        )}
                        <span>Add</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
