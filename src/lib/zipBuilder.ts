export interface ZipInputEntry {
  path: string;
  content: string | Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Creates a standards-compliant PKZIP archive (Store method, UTF-8 filenames)
 * with zero external runtime dependencies. Works identically in browsers and Node.js.
 */
export function createZipBytes(entries: ZipInputEntry[], now = new Date()): Uint8Array {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime(now);

  interface PreparedRecord {
    nameBytes: Uint8Array;
    dataBytes: Uint8Array;
    crc: number;
    offset: number;
  }

  const localParts: Uint8Array[] = [];
  const records: PreparedRecord[] = [];
  let offset = 0;

  for (const entry of entries) {
    const normalizedPath = entry.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedPath) continue;

    const nameBytes = encoder.encode(normalizedPath);
    const dataBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = computeCrc32(dataBytes);

    // Local file header (30 bytes + filename length)
    const header = new Uint8Array(30 + nameBytes.length);
    const dv = new DataView(header.buffer);
    dv.setUint32(0, 0x04034b50, true); // Local file header signature
    dv.setUint16(4, 20, true); // Version needed to extract (2.0)
    dv.setUint16(6, 0x0800, true); // General purpose bit flag: UTF-8 filename
    dv.setUint16(8, 0, true); // Compression method: 0 (Store)
    dv.setUint16(10, dosTime, true);
    dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, dataBytes.length, true); // Compressed size
    dv.setUint32(22, dataBytes.length, true); // Uncompressed size
    dv.setUint16(26, nameBytes.length, true);
    dv.setUint16(28, 0, true); // Extra field length
    header.set(nameBytes, 30);

    records.push({ nameBytes, dataBytes, crc, offset });
    localParts.push(header, dataBytes);
    offset += header.length + dataBytes.length;
  }

  const centralParts: Uint8Array[] = [];
  let centralSize = 0;

  for (const rec of records) {
    const cd = new Uint8Array(46 + rec.nameBytes.length);
    const dv = new DataView(cd.buffer);
    dv.setUint32(0, 0x02014b50, true); // Central directory file header signature
    dv.setUint16(4, 20, true); // Version made by
    dv.setUint16(6, 20, true); // Version needed to extract
    dv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    dv.setUint16(10, 0, true); // Store
    dv.setUint16(12, dosTime, true);
    dv.setUint16(14, dosDate, true);
    dv.setUint32(16, rec.crc, true);
    dv.setUint32(20, rec.dataBytes.length, true);
    dv.setUint32(24, rec.dataBytes.length, true);
    dv.setUint16(28, rec.nameBytes.length, true);
    dv.setUint16(30, 0, true); // Extra field length
    dv.setUint16(32, 0, true); // Comment length
    dv.setUint16(34, 0, true); // Disk number start
    dv.setUint16(36, 0, true); // Internal attributes
    dv.setUint32(38, 0, true); // External attributes
    dv.setUint32(42, rec.offset, true); // Relative offset of local header
    cd.set(rec.nameBytes, 46);

    centralParts.push(cd);
    centralSize += cd.length;
  }

  // End of Central Directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(4, 0, true);
  eocdView.setUint16(6, 0, true);
  eocdView.setUint16(8, records.length, true);
  eocdView.setUint16(10, records.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);
  eocdView.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const archive = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const cd of centralParts) {
    archive.set(cd, cursor);
    cursor += cd.length;
  }
  archive.set(eocd, cursor);

  return archive;
}

export function createZipBlob(entries: ZipInputEntry[], now = new Date()): Blob {
  const bytes = createZipBytes(entries, now);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/zip' });
}
