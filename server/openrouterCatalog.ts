import {
  CREDITS_PER_USD,
  DEFAULT_OPENROUTER_PROFIT_MARGIN_PERCENT,
  getRetailMultiplierForMargin,
} from '../shared/billingLogic';
import {
  classifyModelProviderFamily,
  getProviderFamilyMeta,
} from '../shared/providerFamilies';
import type { ModelCapability } from '../shared/types';

export interface LiveModelSuggestion {
  modelKey: string;
  displayName: string;
  description: string;
  vendorFamilyId: string;
  vendorFamilyLabel: string;
  capabilities: ModelCapability[];
  providerInputCostPer1m: number;
  providerOutputCostPer1m: number;
  creditCostBase: number;
  creditCostPer1kTokens: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  minPlanTier: number;
  isFreeOnOpenRouter: boolean;
  createdTimestamp: number;
}

interface OpenRouterRawModel {
  id?: string;
  name?: string;
  description?: string;
  created?: number;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string | number;
    completion?: string | number;
    image?: string | number;
  };
  top_provider?: {
    context_length?: number;
    max_completion_tokens?: number;
  };
}

const CACHE_TTL_MS = 15 * 60 * 1000;
let cachedModels: LiveModelSuggestion[] | null = null;
let cachedAt = 0;

function parseUsdPer1m(raw: string | number | undefined): number {
  if (raw === undefined || raw === null) return 0;
  const num = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
  if (!Number.isFinite(num) || num <= 0) return 0;
  // OpenRouter returns USD per 1 token; convert to USD per 1M tokens rounded cleanly
  const per1m = num * 1_000_000;
  return Number(Math.min(500, per1m).toFixed(4));
}

function cleanDisplayName(rawName: string | undefined, modelKey: string): string {
  const base = (rawName || '').trim();
  if (base) {
    // Strip redundant "Vendor: Model" prefix when present (e.g. "DeepSeek: DeepSeek R1" -> "DeepSeek R1")
    const colonIdx = base.indexOf(':');
    if (colonIdx > 0 && colonIdx < 28) {
      const after = base.slice(colonIdx + 1).trim();
      if (after.length >= 3) {
        return after.slice(0, 110);
      }
    }
    return base.slice(0, 110);
  }
  const slugPart = modelKey.includes('/') ? modelKey.split('/').slice(1).join('/') : modelKey;
  return slugPart
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
    .slice(0, 110);
}

function cleanDescription(rawDesc: string | undefined, displayName: string, vendorLabel: string): string {
  const text = (rawDesc || '').replace(/\s+/g, ' ').trim();
  if (!text) {
    return `${vendorLabel} ${displayName} available via OpenRouter.`;
  }
  // Keep crisp first 1-2 sentences within 220 chars
  if (text.length <= 220) return text;
  const cut = text.slice(0, 217);
  const lastPeriod = cut.lastIndexOf('. ');
  if (lastPeriod >= 90) {
    return cut.slice(0, lastPeriod + 1);
  }
  return `${cut.trimEnd()}...`;
}

function detectCapabilities(raw: OpenRouterRawModel, modelKey: string, displayName: string): ModelCapability[] {
  const inputMods = (raw.architecture?.input_modalities || []).map((m) => m.toLowerCase());
  const outputMods = (raw.architecture?.output_modalities || []).map((m) => m.toLowerCase());
  const modality = (raw.architecture?.modality || '').toLowerCase();
  const combined = `${modelKey} ${displayName}`.toLowerCase();

  const caps = new Set<ModelCapability>();
  const outputsText =
    outputMods.length === 0 || outputMods.includes('text') || modality.includes('->text');
  const outputsImage = outputMods.includes('image') || modality.includes('->image');
  const outputsVideo = outputMods.includes('video') || modality.includes('->video');

  if (outputsText) {
    caps.add('chat');
    caps.add('writing');
    caps.add('coding');
  }
  if (inputMods.includes('image') || modality.startsWith('text+image') || /\bvision\b|\bvl\b/.test(combined)) {
    caps.add('vision');
  }
  if (outputsImage || /\bimage\b|\bflux\b|\bdall-e\b|\bimagen\b|\bnano-banana\b/.test(combined)) {
    caps.add('image');
  }
  if (outputsVideo || /\bveo\b|\bsora\b|\bvideo\b/.test(combined)) {
    caps.add('video');
  }
  if (
    /\b(r1|o1|o3|o4|reason|thinking|qwq|pro|opus|sonnet|deepthink|grok-4)\b/.test(combined)
  ) {
    caps.add('reasoning');
  }

  if (caps.size === 0) {
    caps.add('chat');
    caps.add('writing');
    caps.add('coding');
  }

  return Array.from(caps);
}

function suggestPlanTier(inputPer1m: number, outputPer1m: number, caps: ModelCapability[]): number {
  if (caps.includes('video') && !caps.includes('chat')) return 2;
  if (caps.includes('image') && !caps.includes('chat')) return 1;
  const blended = inputPer1m + outputPer1m;
  if (blended <= 1.2) return 0; // Free & all plans
  if (blended <= 4.5) return 1; // Starter+
  if (blended <= 18) return 2; // Pro+
  return 3; // Business only (ultra-expensive flagship)
}

function suggestCreditsPer1k(inputPer1m: number, outputPer1m: number): number {
  const mult = getRetailMultiplierForMargin(DEFAULT_OPENROUTER_PROFIT_MARGIN_PERCENT);
  // Weighted average 1k tokens (60% input, 40% output)
  const usdPer1k = (inputPer1m * 0.6 + outputPer1m * 0.4) / 1000;
  const credits = Math.round(usdPer1k * mult * CREDITS_PER_USD);
  return Math.max(100, credits);
}

function mapRawOpenRouterModel(raw: OpenRouterRawModel): LiveModelSuggestion | null {
  const modelKey = (raw.id || '').trim();
  if (!modelKey || modelKey.length > 120) return null;
  // Skip internal OpenRouter meta routers like openrouter/auto
  if (modelKey === 'openrouter/auto' || modelKey === 'openrouter/bodybuilder') return null;

  const displayName = cleanDisplayName(raw.name, modelKey);
  const capabilities = detectCapabilities(raw, modelKey, displayName);
  const inputCost = parseUsdPer1m(raw.pricing?.prompt);
  const outputCost = parseUsdPer1m(raw.pricing?.completion);

  const detectedFamily =
    classifyModelProviderFamily({
      id: `live-${modelKey}`,
      modelKey,
      displayName,
      capabilities: capabilities.includes('chat') ? capabilities : [...capabilities, 'chat'],
      providerSlug: 'openrouter',
    }) || 'openrouter-other';
  const familyMeta = getProviderFamilyMeta(detectedFamily);

  const rawCtx = Number(raw.context_length || raw.top_provider?.context_length || 128000);
  const maxInputTokens = Math.max(4096, Math.min(2_000_000, Math.floor(rawCtx || 128000)));
  const rawMaxOut = Number(raw.top_provider?.max_completion_tokens || 8192);
  const maxOutputTokens = Math.max(512, Math.min(128_000, Math.floor(rawMaxOut || 8192)));

  const isFree = inputCost === 0 && outputCost === 0;
  const minPlanTier = suggestPlanTier(inputCost, outputCost, capabilities);
  const creditCostPer1kTokens = suggestCreditsPer1k(inputCost, outputCost);
  const creditCostBase = capabilities.includes('image') && !capabilities.includes('chat') ? 25000 : 0;

  return {
    modelKey,
    displayName,
    description: cleanDescription(raw.description, displayName, familyMeta.label),
    vendorFamilyId: familyMeta.id,
    vendorFamilyLabel: familyMeta.label,
    capabilities,
    providerInputCostPer1m: inputCost,
    providerOutputCostPer1m: outputCost,
    creditCostBase,
    creditCostPer1kTokens,
    maxInputTokens,
    maxOutputTokens,
    minPlanTier,
    isFreeOnOpenRouter: isFree,
    createdTimestamp: Number(raw.created || 0),
  };
}

const FALLBACK_POPULAR_MODELS: LiveModelSuggestion[] = [
  {
    modelKey: 'deepseek/deepseek-r1',
    displayName: 'DeepSeek R1',
    description: 'DeepSeek flagship reasoning model for math, code, and multi-step analysis.',
    vendorFamilyId: 'deepseek',
    vendorFamilyLabel: 'DeepSeek',
    capabilities: ['chat', 'writing', 'coding', 'reasoning'],
    providerInputCostPer1m: 0.55,
    providerOutputCostPer1m: 2.19,
    creditCostBase: 0,
    creditCostPer1kTokens: 1500,
    maxInputTokens: 163840,
    maxOutputTokens: 16384,
    minPlanTier: 1,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1737331200,
  },
  {
    modelKey: 'deepseek/deepseek-chat-v3-0324',
    displayName: 'DeepSeek V3',
    description: 'Fast, low-cost DeepSeek general & coding model via OpenRouter.',
    vendorFamilyId: 'deepseek',
    vendorFamilyLabel: 'DeepSeek',
    capabilities: ['chat', 'writing', 'coding'],
    providerInputCostPer1m: 0.27,
    providerOutputCostPer1m: 1.1,
    creditCostBase: 0,
    creditCostPer1kTokens: 750,
    maxInputTokens: 163840,
    maxOutputTokens: 16384,
    minPlanTier: 0,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1742774400,
  },
  {
    modelKey: 'meta-llama/llama-4-maverick',
    displayName: 'Llama 4 Maverick',
    description: 'Meta Llama 4 multimodal open-weight model with strong reasoning and coding.',
    vendorFamilyId: 'meta-llama',
    vendorFamilyLabel: 'Meta Llama',
    capabilities: ['chat', 'writing', 'coding', 'vision'],
    providerInputCostPer1m: 0.2,
    providerOutputCostPer1m: 0.6,
    creditCostBase: 0,
    creditCostPer1kTokens: 450,
    maxInputTokens: 1000000,
    maxOutputTokens: 16384,
    minPlanTier: 0,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1743811200,
  },
  {
    modelKey: 'qwen/qwen3-235b-a22b',
    displayName: 'Qwen3 235B',
    description: 'Alibaba Qwen3 flagship MoE model for multilingual chat, math, and coding.',
    vendorFamilyId: 'qwen',
    vendorFamilyLabel: 'Qwen',
    capabilities: ['chat', 'writing', 'coding', 'reasoning'],
    providerInputCostPer1m: 0.2,
    providerOutputCostPer1m: 0.6,
    creditCostBase: 0,
    creditCostPer1kTokens: 450,
    maxInputTokens: 131072,
    maxOutputTokens: 16384,
    minPlanTier: 0,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1745884800,
  },
  {
    modelKey: 'mistralai/mistral-large-2411',
    displayName: 'Mistral Large',
    description: 'Mistral AI flagship model for European/multilingual reasoning and code.',
    vendorFamilyId: 'mistralai',
    vendorFamilyLabel: 'Mistral',
    capabilities: ['chat', 'writing', 'coding'],
    providerInputCostPer1m: 2,
    providerOutputCostPer1m: 6,
    creditCostBase: 0,
    creditCostPer1kTokens: 4500,
    maxInputTokens: 128000,
    maxOutputTokens: 16384,
    minPlanTier: 2,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1731888000,
  },
  {
    modelKey: 'perplexity/sonar-pro',
    displayName: 'Perplexity Sonar Pro',
    description: 'Perplexity search-grounded model with real-time web knowledge.',
    vendorFamilyId: 'perplexity',
    vendorFamilyLabel: 'Perplexity',
    capabilities: ['chat', 'writing', 'reasoning'],
    providerInputCostPer1m: 3,
    providerOutputCostPer1m: 15,
    creditCostBase: 0,
    creditCostPer1kTokens: 9750,
    maxInputTokens: 200000,
    maxOutputTokens: 8192,
    minPlanTier: 2,
    isFreeOnOpenRouter: false,
    createdTimestamp: 1737417600,
  },
];

export async function fetchLiveOpenRouterCatalog(forceRefresh = false): Promise<{
  models: LiveModelSuggestion[];
  source: 'live' | 'cache' | 'fallback';
  totalLiveCount: number;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedModels && now - cachedAt < CACHE_TTL_MS) {
    return {
      models: cachedModels,
      source: 'cache',
      totalLiveCount: cachedModels.length,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: {
        Accept: 'application/json',
        'HTTP-Referer': 'https://sostaai.app',
        'X-Title': 'SostaAI',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`OpenRouter catalog HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { data?: OpenRouterRawModel[] };
    const mapped = (payload.data || [])
      .map(mapRawOpenRouterModel)
      .filter((item): item is LiveModelSuggestion => item !== null);

    if (mapped.length > 0) {
      cachedModels = mapped;
      cachedAt = now;
      return {
        models: mapped,
        source: 'live',
        totalLiveCount: mapped.length,
      };
    }
  } catch {
    if (cachedModels && cachedModels.length > 0) {
      return {
        models: cachedModels,
        source: 'cache',
        totalLiveCount: cachedModels.length,
      };
    }
  } finally {
    clearTimeout(timeout);
  }

  return {
    models: FALLBACK_POPULAR_MODELS,
    source: 'fallback',
    totalLiveCount: FALLBACK_POPULAR_MODELS.length,
  };
}

const FEATURED_VENDORS = new Set([
  'deepseek',
  'meta-llama',
  'qwen',
  'mistralai',
  'perplexity',
  'chatgpt',
  'claude',
  'gemini',
  'grok',
  'moonshotai',
  'minimax',
  'cohere',
]);

export function searchLiveModelSuggestions(
  catalog: LiveModelSuggestion[],
  query: string,
  limit = 24
): LiveModelSuggestion[] {
  const q = query.trim().toLowerCase();
  const boundedLimit = Math.max(1, Math.min(60, limit));

  if (!q) {
    // Show newest & popular flagship models across vendors when search box is empty
    return [...catalog]
      .sort((a, b) => {
        const aFeat = FEATURED_VENDORS.has(a.vendorFamilyId) ? 1 : 0;
        const bFeat = FEATURED_VENDORS.has(b.vendorFamilyId) ? 1 : 0;
        if (aFeat !== bFeat) return bFeat - aFeat;
        return b.createdTimestamp - a.createdTimestamp;
      })
      .slice(0, boundedLimit);
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: LiveModelSuggestion; score: number }> = [];

  for (const item of catalog) {
    const keyLower = item.modelKey.toLowerCase();
    const nameLower = item.displayName.toLowerCase();
    const vendorLower = `${item.vendorFamilyId} ${item.vendorFamilyLabel}`.toLowerCase();
    const haystack = `${keyLower} ${nameLower} ${vendorLower}`;

    if (!tokens.every((t) => haystack.includes(t))) continue;

    let score = 0;
    if (keyLower === q || nameLower === q) score += 1000;
    else if (keyLower.startsWith(q) || nameLower.startsWith(q)) score += 500;
    else if (vendorLower.startsWith(q)) score += 320;
    else if (nameLower.includes(q)) score += 220;
    else if (keyLower.includes(q)) score += 180;
    else score += 90;

    if (FEATURED_VENDORS.has(item.vendorFamilyId)) score += 40;
    // Slight preference for newer releases among ties
    score += Math.min(25, Math.floor(item.createdTimestamp / 100_000_000));

    scored.push({ item, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.item.createdTimestamp - a.item.createdTimestamp)
    .slice(0, boundedLimit)
    .map((s) => s.item);
}
