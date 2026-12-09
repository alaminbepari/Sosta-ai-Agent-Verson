import type { ImageAspectRatio, WorkspaceMode } from './types';

export type UnifiedCapabilityMode = 'auto' | 'coding' | 'image' | 'video';
export type UnifiedTurnIntentKind = 'chat' | 'coding' | 'image' | 'video';

export interface UnifiedTurnIntent {
  kind: UnifiedTurnIntentKind;
  imageAspectRatio: ImageAspectRatio;
  videoAspectRatio: '16:9' | '9:16';
  videoDuration: '5s' | '8s' | '10s' | '15s';
}

const CODE_BUILD_NOUN_RE =
  /(?:\b(?:app|web\s*app|webapp|website|site|webpage|landing\s*page|dashboard|widget|component|calculator|tracker|portfolio|game|navbar|sidebar|modal|form|login\s*page|admin\s*panel|kanban|todo|timer|pomodoro|chart|table|card|button|layout|next\.?js|react|typescript|javascript|html|css|tailwind|script|api|code|ui)\b|অ্যাপ|ওয়েবসাইট|ওয়েবসাইট|কোড|ড্যাশবোর্ড)/i;

const CODE_ACTION_RE =
  /(?:\b(?:build|create|make|design|develop|code|write|fix|edit|update|change|add|refactor|improve|convert|implement|banau|banao|baniye|likho|kore\s*dau|koro)\b|বানাও|বানিয়ে|বানিয়ে|তৈরি|লিখে\s*দাও|ঠিক\s*কর)/i;

const VIDEO_TARGET_RE =
  /(?:\b(?:video|videos|clip|reel|animation|animated\s+video|short\s+film|motion\s+video|cinematic\s+video|text[\s-]to[\s-]video)\b|ভিডিও)/i;

const IMAGE_TARGET_RE =
  /(?:\b(?:image|images|picture|pic|photo|photograph|illustration|artwork|painting|drawing|sketch|poster|thumbnail|banner|wallpaper|avatar|portrait|logo|icon|chobi)\b|ছবি|ইমেজ|লোগো|পোস্টার)/i;

const MEDIA_ACTION_RE =
  /(?:\b(?:generate|create|make|draw|paint|render|sketch|design|produce|show\s+me|turn\s+into|banau|banao|baniye|ako|kore\s*dau)\b|বানাও|বানিয়ে|বানিয়ে|আঁকো|আঁক|এঁকে|তৈরি|দাও)/i;

const NON_GENERATION_QUESTION_RE =
  /^\s*(what\s+is|what\s+are|explain|how\s+does|how\s+to|why\s+|tell\s+me\s+about|compare|difference\s+between|search\s+)/i;

function extractVideoDuration(prompt: string): '5s' | '8s' | '10s' | '15s' {
  if (/\b15\s*(?:s|sec|secs|second|seconds)\b/i.test(prompt)) return '15s';
  if (/\b10\s*(?:s|sec|secs|second|seconds)\b/i.test(prompt)) return '10s';
  if (/\b8\s*(?:s|sec|secs|second|seconds)\b/i.test(prompt)) return '8s';
  return '5s';
}

function extractImageAspectRatio(prompt: string): ImageAspectRatio {
  if (/\b16\s*:\s*9\b|\bwidescreen\b|\blandscape\b|\bbanner\b|\byoutube\s+thumbnail\b/i.test(prompt)) {
    return '16:9';
  }
  if (/\b9\s*:\s*16\b|\bvertical\b|\bstory\b|\breels?\b|\bshorts?\b|\bwallpaper\b/i.test(prompt)) {
    return '9:16';
  }
  if (/\b4\s*:\s*3\b/i.test(prompt)) return '4:3';
  if (/\b3\s*:\s*4\b|\bportrait\b/i.test(prompt)) return '3:4';
  return '1:1';
}

/**
 * Classifies what a single unified Chat message is asking for (interactive coding/Canvas app,
 * inline AI image generation, inline AI video generation, or general/web chat), so users can
 * access every capability directly from the default Chat interface.
 */
export function detectUnifiedChatIntent(params: {
  prompt: string;
  mode: WorkspaceMode;
  capabilityOverride?: UnifiedCapabilityMode;
  hasExistingCodingArtifacts?: boolean;
}): UnifiedTurnIntent {
  const prompt = (params.prompt || '').trim();
  const imageAspectRatio = extractImageAspectRatio(prompt);
  const videoAspectRatio: '16:9' | '9:16' = /\b9\s*:\s*16\b|\bvertical\b|\breels?\b|\bshorts?\b|\bportrait\b/i.test(
    prompt
  )
    ? '9:16'
    : '16:9';
  const videoDuration = extractVideoDuration(prompt);

  if (params.mode === 'coding') {
    return { kind: 'coding', imageAspectRatio, videoAspectRatio, videoDuration };
  }

  if (params.mode !== 'chat') {
    return { kind: 'chat', imageAspectRatio, videoAspectRatio, videoDuration };
  }

  if (params.capabilityOverride && params.capabilityOverride !== 'auto') {
    return {
      kind: params.capabilityOverride,
      imageAspectRatio,
      videoAspectRatio,
      videoDuration,
    };
  }

  const hasCodeBuildNoun = CODE_BUILD_NOUN_RE.test(prompt);
  const hasCodeAction = CODE_ACTION_RE.test(prompt);
  const hasVideoTarget = VIDEO_TARGET_RE.test(prompt);
  const hasImageTarget = IMAGE_TARGET_RE.test(prompt);
  const hasMediaAction = MEDIA_ACTION_RE.test(prompt);
  const isPureInformationalQuestion = NON_GENERATION_QUESTION_RE.test(prompt) && !hasCodeBuildNoun;

  // Explicit code/app builds win if user asks to build a video player app / image gallery website
  if (hasCodeBuildNoun && hasCodeAction && !/\b(logo|poster|photo|picture|portrait|thumbnail|video\s+of|clip\s+of)\b/i.test(prompt)) {
    return { kind: 'coding', imageAspectRatio, videoAspectRatio, videoDuration };
  }

  if (!isPureInformationalQuestion && hasVideoTarget && hasMediaAction) {
    return { kind: 'video', imageAspectRatio, videoAspectRatio, videoDuration };
  }

  if (!isPureInformationalQuestion && hasImageTarget && hasMediaAction && !hasCodeBuildNoun) {
    return { kind: 'image', imageAspectRatio, videoAspectRatio, videoDuration };
  }

  // Follow-ups in an active coding conversation (e.g. "make the button green" / "fix this error") stay in coding
  if (params.hasExistingCodingArtifacts && !hasImageTarget && !hasVideoTarget) {
    if (hasCodeBuildNoun || hasCodeAction || /\b(color|dark\s*mode|mobile|responsive|footer|header|error|bug|preview)\b/i.test(prompt)) {
      return { kind: 'coding', imageAspectRatio, videoAspectRatio, videoDuration };
    }
  }

  return { kind: 'chat', imageAspectRatio, videoAspectRatio, videoDuration };
}
