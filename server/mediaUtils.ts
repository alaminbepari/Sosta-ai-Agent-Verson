export function parseBase64DataUrl(
  dataUrl: string
): { mimeType: string; buffer: Buffer } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const match = /^data:([^;]+);base64$/i.exec(header.trim());
  if (!match) return null;
  const mimeType = match[1].trim().toLowerCase();
  const base64Body = dataUrl.slice(commaIdx + 1).trim();
  if (!base64Body) return null;
  try {
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.byteLength === 0) return null;
    return { mimeType, buffer };
  } catch {
    return null;
  }
}

export type ByteRangeResult =
  | { kind: 'full'; start: number; end: number }
  | { kind: 'partial'; start: number; end: number }
  | { kind: 'invalid' };

export function parseByteRangeHeader(
  rangeHeader: string | undefined,
  totalSize: number
): ByteRangeResult {
  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    return { kind: 'invalid' };
  }
  if (!rangeHeader || !rangeHeader.trim()) {
    return { kind: 'full', start: 0, end: totalSize - 1 };
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return { kind: 'invalid' };
  }
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) {
    return { kind: 'invalid' };
  }

  let start: number;
  let end: number;

  if (!startStr && endStr) {
    // Suffix byte range: bytes=-500
    const suffixLen = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
      return { kind: 'invalid' };
    }
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number.parseInt(startStr, 10);
    end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize) {
      return { kind: 'invalid' };
    }
    end = Math.min(end, totalSize - 1);
    if (end < start) {
      return { kind: 'invalid' };
    }
  }

  return { kind: 'partial', start, end };
}
