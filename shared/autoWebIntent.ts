const EXPLICIT_URL_PATTERN = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i;

const EXPLICIT_WEB_LOOKUP_PATTERNS: RegExp[] = [
  /\b(search\s+(?:the\s+)?web|search\s+online|web\s+search|google\s+(?:for|this|that|it)|look\s+up\s+(?:online|on\s+(?:the\s+)?web)|browse\s+(?:the\s+)?web|fetch\s+(?:this\s+)?url|read\s+(?:this\s+)?(?:link|page|url)|open\s+(?:this\s+)?(?:link|url))\b/i,
  /\b(latest\s+(?:news|version|release|price|prices|update|updates|score|scores)|current\s+(?:price|prices|weather|news|version|rate)|today'?s\s+(?:news|weather|price|match|score)|live\s+(?:score|scores|price|weather|news))\b/i,
  /\b(ajker\s+(?:khobor|news|weather|dam|price)|net\s+theke\s+(?:search|khuje)|web\s+theke\s+(?:search|khuje)|online\s+(?:search|theke)|google\s+kore)\b/i,
  /(ওয়েব\s*সার্চ|গুগল\s*কর|আজকের\s*খবর|সর্বশেষ\s*(?:খবর|আপডেট|দাম)|লাইভ\s*স্কোর)/u,
];

/**
 * Detects whether a prompt implicitly requires live web search or URL fetching
 * so normal Chat automatically enables web tools without requiring a manual toggle.
 */
export function detectAutoWebResearch(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (EXPLICIT_URL_PATTERN.test(trimmed)) return true;
  return EXPLICIT_WEB_LOOKUP_PATTERNS.some((pattern) => pattern.test(trimmed));
}
