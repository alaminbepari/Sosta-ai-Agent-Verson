export type VoiceLocale =
  | 'auto'
  | 'en-US'
  | 'bn-BD'
  | 'hi-IN'
  | 'ur-PK'
  | 'ar-SA'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE'
  | 'ja-JP'
  | 'ko-KR'
  | 'zh-CN';

export interface DetectedLanguageInfo {
  code: string;
  locale: Exclude<VoiceLocale, 'auto'>;
  label: string;
  isRomanized?: boolean;
}

export type VoiceCommandAction =
  | { type: 'none' }
  | { type: 'new_chat' }
  | { type: 'close_voice' }
  | { type: 'stop_speaking' };

export interface VadState {
  speechStarted: boolean;
  speechStartedAt: number | null;
  lastVoiceAt: number | null;
  peakLevel: number;
}

export interface VadDecision {
  nextState: VadState;
  shouldCommit: boolean;
  shouldDiscard: boolean;
}

export function createInitialVadState(): VadState {
  return {
    speechStarted: false,
    speechStartedAt: null,
    lastVoiceAt: null,
    peakLevel: 0,
  };
}

/**
 * Pure Voice Activity Detection (VAD) state transition helper.
 * Detects when user speech starts and triggers automatic turn commit
 * after a natural silence pause, matching ChatGPT / Gemini Live hands-free flow.
 */
export function evaluateVadFrame(
  state: VadState,
  rmsLevel: number,
  nowMs: number,
  config?: {
    speechThreshold?: number;
    silenceCommitMs?: number;
    minSpeechDurationMs?: number;
    maxUtteranceMs?: number;
  }
): VadDecision {
  const speechThreshold = config?.speechThreshold ?? 0.045;
  const silenceCommitMs = config?.silenceCommitMs ?? 1350;
  const minSpeechDurationMs = config?.minSpeechDurationMs ?? 320;
  const maxUtteranceMs = config?.maxUtteranceMs ?? 25_000;

  const peakLevel = Math.max(state.peakLevel, rmsLevel);

  if (rmsLevel >= speechThreshold) {
    const startedAt = state.speechStartedAt ?? nowMs;
    const nextState: VadState = {
      speechStarted: true,
      speechStartedAt: startedAt,
      lastVoiceAt: nowMs,
      peakLevel,
    };
    const elapsed = nowMs - startedAt;
    if (elapsed >= maxUtteranceMs) {
      return { nextState, shouldCommit: true, shouldDiscard: false };
    }
    return { nextState, shouldCommit: false, shouldDiscard: false };
  }

  if (!state.speechStarted || state.speechStartedAt === null || state.lastVoiceAt === null) {
    return {
      nextState: { ...state, peakLevel },
      shouldCommit: false,
      shouldDiscard: false,
    };
  }

  const silenceElapsed = nowMs - state.lastVoiceAt;
  const speechDuration = state.lastVoiceAt - state.speechStartedAt;

  if (silenceElapsed >= silenceCommitMs) {
    if (speechDuration < minSpeechDurationMs && peakLevel < speechThreshold * 2.2) {
      return {
        nextState: createInitialVadState(),
        shouldCommit: false,
        shouldDiscard: true,
      };
    }
    return {
      nextState: { ...state, peakLevel },
      shouldCommit: true,
      shouldDiscard: false,
    };
  }

  return {
    nextState: { ...state, peakLevel },
    shouldCommit: false,
    shouldDiscard: false,
  };
}

/**
 * Normalizes MediaRecorder MIME types (e.g. "audio/webm;codecs=opus" -> "audio/webm")
 * into clean audio MIME types supported by Gemini audio transcription.
 */
export function normalizeAudioMimeType(rawMime?: string | null): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  const allowed = new Set([
    'audio/webm',
    'audio/mp4',
    'audio/m4a',
    'audio/ogg',
    'audio/wav',
    'audio/wave',
    'audio/x-wav',
    'audio/mpeg',
    'audio/mp3',
    'audio/aac',
    'audio/flac',
  ]);
  if (allowed.has(base)) {
    if (base === 'audio/wave' || base === 'audio/x-wav') return 'audio/wav';
    if (base === 'audio/m4a') return 'audio/mp4';
    return base;
  }
  return 'audio/webm';
}

export function safeTrim(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Safely extracts a normalized transcript and language label from an arbitrary
 * API payload without throwing if fields are missing or non-string (e.g. proxy HTML).
 */
export function extractSafeTranscript(
  payload: unknown,
  fallback?: unknown
): { transcript: string; languageLabel: string } {
  const obj =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : null;
  const primary = safeTrim(obj?.transcript);
  const backup = safeTrim(fallback);
  const transcript = primary || backup;
  const rawLabel = safeTrim(obj?.languageLabel);
  const languageLabel = primary && rawLabel ? rawLabel : 'Auto';
  return { transcript, languageLabel };
}

/**
 * Converts technical network, proxy, or API version errors into clean user-facing copy.
 */
export function formatVoiceErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? safeTrim(err.message) : safeTrim(err);
  if (
    !raw ||
    /cannot read properties of undefined|reading 'trim'/i.test(raw)
  ) {
    return 'Unable to transcribe audio right now. Please try again.';
  }
  if (
    /endpoint not found|not found for api version|unexpected server response|<!doctype|<html/i.test(
      raw
    )
  ) {
    return 'Voice transcription service is reconnecting. Please refresh and try again.';
  }
  return raw;
}

export function stripMarkdownForSpeech(text: string): string {
  if (typeof text !== 'string' || !text) return '';
  return text
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]+/g, ' ')
    .replace(/\|/g, ', ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BANGLISH_WORDS = new Set([
  'ami',
  'amr',
  'amar',
  'tumi',
  'tmi',
  'tomar',
  'apni',
  'apnar',
  'kemon',
  'acho',
  'aso',
  'achen',
  'valo',
  'bhalo',
  'kotha',
  'bolte',
  'bolo',
  'bolen',
  'korbo',
  'korte',
  'kora',
  'kore',
  'koro',
  'korce',
  'korco',
  'hobe',
  'hbe',
  'hoice',
  'hoyeche',
  'kivabe',
  'ki',
  'keno',
  'kno',
  'kothay',
  'kothai',
  'akhn',
  'ekhon',
  'ekta',
  'seta',
  'oita',
  'eta',
  'jodi',
  'tahole',
  'kintu',
  'ar',
  'sob',
  'shob',
  'kicu',
  'kichu',
  'bujhte',
  'parchi',
  'parbo',
  'pare',
  'dao',
  'dau',
  'dibe',
  'dibo',
  'lagbe',
  'dhonnobad',
  'vai',
  'bhai',
  'bondu',
  'bondhu',
  'bhasha',
  'vasa',
  'vasatey',
  'bangla',
  'bangladesh',
  'taka',
  'ajke',
  'kalke',
  'barite',
  'kaj',
  'jey',
  'jno',
  'jeno',
  'moto',
  'rokom',
  'sundor',
  'purata',
  'hocce',
  'hoche',
]);

const HINGLISH_WORDS = new Set([
  'kya',
  'kaise',
  'hai',
  'hain',
  'hoon',
  'nahi',
  'nhi',
  'mera',
  'meri',
  'tumhara',
  'aap',
  'aapka',
  'mujhe',
  'karna',
  'karo',
  'karke',
  'batao',
  'bataiye',
  'samjhao',
  'theek',
  'accha',
  'achha',
  'bahut',
  'kyunki',
  'lekin',
  'aur',
  'hindi',
  'dost',
  'yaar',
  'shukriya',
  'dhanyavad',
]);

export function detectLanguageMetadata(text: string): DetectedLanguageInfo {
  const sample = safeTrim(text);
  if (!sample) {
    return { code: 'en', locale: 'en-US', label: 'Auto' };
  }

  // Script-based instant detection for non-Latin scripts
  if ((sample.match(/[\u0980-\u09FF]/g) ?? []).length >= 2) {
    return { code: 'bn', locale: 'bn-BD', label: 'বাংলা' };
  }
  if ((sample.match(/[\u0900-\u097F]/g) ?? []).length >= 2) {
    return { code: 'hi', locale: 'hi-IN', label: 'हिन्दी' };
  }
  if ((sample.match(/[\u0600-\u06FF]/g) ?? []).length >= 2) {
    // Distinguish Urdu-specific letters (پ چ ژ گ ے ٹ ڈ ڑ ں) from Arabic
    if (/[\u067E\u0686\u0698\u06AF\u06D2\u0679\u0688\u0691\u06BA]/.test(sample)) {
      return { code: 'ur', locale: 'ur-PK', label: 'اردو' };
    }
    return { code: 'ar', locale: 'ar-SA', label: 'العربية' };
  }
  if ((sample.match(/[\u3040-\u30FF]/g) ?? []).length >= 2) {
    return { code: 'ja', locale: 'ja-JP', label: '日本語' };
  }
  if ((sample.match(/[\uAC00-\uD7AF]/g) ?? []).length >= 2) {
    return { code: 'ko', locale: 'ko-KR', label: '한국어' };
  }
  if ((sample.match(/[\u4E00-\u9FFF]/g) ?? []).length >= 2) {
    return { code: 'zh', locale: 'zh-CN', label: '中文' };
  }

  // Tokenize Latin words to detect Romanized Banglish / Hinglish / European languages
  const words = sample
    .toLowerCase()
    .replace(/[^a-z\u00C0-\u024F\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let banglishHits = 0;
  let hinglishHits = 0;
  for (const w of words) {
    if (BANGLISH_WORDS.has(w)) banglishHits += 1;
    if (HINGLISH_WORDS.has(w)) hinglishHits += 1;
  }

  if (banglishHits >= 2 || (words.length <= 4 && banglishHits >= 1 && hinglishHits === 0)) {
    return { code: 'bn-Latn', locale: 'bn-BD', label: 'Banglish', isRomanized: true };
  }
  if (hinglishHits >= 2) {
    return { code: 'hi-Latn', locale: 'hi-IN', label: 'Hinglish', isRomanized: true };
  }

  // Basic Spanish / French / German accents & function-word detection
  if (/[¿¡ñ]|\b(hola|gracias|por favor|cómo|estás|puedes|quiero)\b/i.test(sample)) {
    return { code: 'es', locale: 'es-ES', label: 'Español' };
  }
  if (/\b(bonjour|merci|comment|pouvez|je suis|s'il vous plaît)\b/i.test(sample)) {
    return { code: 'fr', locale: 'fr-FR', label: 'Français' };
  }
  if (/[ß]|\b(hallo|danke|bitte|können|ich möchte|wie geht)\b/i.test(sample)) {
    return { code: 'de', locale: 'de-DE', label: 'Deutsch' };
  }

  return { code: 'en', locale: 'en-US', label: 'English' };
}

export function detectSpeechLocale(
  text: string,
  fallback: Exclude<VoiceLocale, 'auto'> = 'en-US'
): Exclude<VoiceLocale, 'auto'> {
  if (!text?.trim()) return fallback;
  const detected = detectLanguageMetadata(text);
  // For Romanized Banglish/Hinglish, browser speechSynthesis reads Latin text better in English/local unless native script
  if (detected.isRomanized) return fallback;
  return detected.locale || fallback;
}

/**
 * Recognizes explicit short voice control commands (in English, Bangla, or Banglish)
 * without interfering with normal user questions or tasks.
 */
export function parseVoiceCommand(transcript: string): VoiceCommandAction {
  const normalized = safeTrim(transcript)
    .toLowerCase()
    .replace(/[.!?।,]+$/g, '')
    .replace(/\s+/g, ' ');

  if (!normalized || normalized.length > 42) {
    return { type: 'none' };
  }

  const newChatPatterns = [
    /^(start\s+)?(a\s+)?new chat$/,
    /^clear chat$/,
    /^নতুন চ্যাট(\s+শুরু\s+করো?)?$/,
    /^notun chat(\s+shuru\s+koro)?$/,
  ];
  if (newChatPatterns.some((re) => re.test(normalized))) {
    return { type: 'new_chat' };
  }

  const closeVoicePatterns = [
    /^(close|end|exit|stop)\s+(live\s+)?(voice|voice chat|voice mode|call)$/,
    /^goodbye sosta(\s?ai)?$/,
    /^goodbye zelora$/,
    /^ভ[য়ে]েস(\s+চ্যাট|\s+মোড)?\s+বন্ধ\s+কর(ো|েন)?$/,
    /^voice(\s+chat|\s+mode)?\s+bondho\s+kor(o|en)?$/,
  ];
  if (closeVoicePatterns.some((re) => re.test(normalized))) {
    return { type: 'close_voice' };
  }

  const stopPatterns = [/^(stop|quiet|be quiet|pause)$/, /^থামো?$/, /^thamo$/];
  if (stopPatterns.some((re) => re.test(normalized))) {
    return { type: 'stop_speaking' };
  }

  return { type: 'none' };
}

export function splitSpeechSentences(text: string, maxChunkLength = 220): string[] {
  const clean = stripMarkdownForSpeech(text);
  if (!clean) return [];

  // Split on English (. ! ?), Bengali/Devanagari dari (।), Arabic question mark (؟), and CJK punctuation
  const rawParts = clean
    .split(/(?<=[.!?।؟。！？])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of rawParts) {
    if (part.length <= maxChunkLength) {
      chunks.push(part);
      continue;
    }
    const words = part.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChunkLength) {
        current += ' ' + word;
      } else {
        chunks.push(current);
        current = word;
      }
    }
    if (current) chunks.push(current);
  }

  return chunks;
}

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
