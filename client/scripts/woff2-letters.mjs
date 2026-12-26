// Which letters a woff2 file draws. A reader of its `cmap` table only: the table is stored as it
// is, inside one brotli stream, so no font library is needed (W3C WOFF2, sections 4 and 5).
import { brotliDecompressSync } from 'node:zlib';

const HEADER = 48;
const CMAP = 0;
const GLYF = 10;
const LOCA = 11;
const ANY_TAG = 63;

function base128(buffer, at) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const byte = buffer[at + i];
    value = value * 128 + (byte & 127);
    if (!(byte & 128)) return [value, at + i + 1];
  }
  throw new Error('a number of the woff2 directory is too long');
}

function cmapOf(file) {
  if (file.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a woff2');
  const tables = file.readUInt16BE(12);
  let at = HEADER;
  let offset = 0;
  let cmap = null;
  for (let i = 0; i < tables; i++) {
    const flags = file[at++];
    const tag = flags & 63;
    if (tag === ANY_TAG) at += 4;
    let length;
    [length, at] = base128(file, at);
    // glyf and loca are transformed unless the version is 3, the other tables unless it is 0
    const version = flags >> 6;
    const transformed =
      tag === GLYF || tag === LOCA ? version !== 3 : version !== 0;
    if (transformed) [length, at] = base128(file, at);
    if (tag === CMAP) cmap = [offset, offset + length];
    offset += length;
  }
  if (!cmap) throw new Error('the font has no cmap');
  const data = brotliDecompressSync(
    file.subarray(at, at + file.readUInt32BE(20)),
  );
  return data.subarray(...cmap);
}

/** The code points of the file, from the Unicode tables of `cmap` (formats 4 and 12). */
export function codePointsOf(file) {
  const cmap = cmapOf(file);
  const found = new Set();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const table = cmap.subarray(cmap.readUInt32BE(4 + i * 8 + 4));
    const format = table.readUInt16BE(0);
    if (format === 12) {
      for (let g = 0; g < table.readUInt32BE(12); g++) {
        const start = table.readUInt32BE(16 + g * 12);
        const end = table.readUInt32BE(16 + g * 12 + 4);
        for (let c = start; c <= end; c++) found.add(c);
      }
    } else if (format === 4) {
      const size = table.readUInt16BE(6);
      for (let s = 0; s < size; s += 2) {
        const end = table.readUInt16BE(14 + s);
        const start = table.readUInt16BE(16 + size + s);
        const delta = table.readUInt16BE(16 + size * 2 + s);
        const rangeAt = 16 + size * 3 + s;
        const range = table.readUInt16BE(rangeAt);
        for (let c = start; c <= end && c < 0xffff; c++) {
          const glyph = range
            ? table.readUInt16BE(rangeAt + range + (c - start) * 2)
            : (c + delta) & 0xffff;
          if (glyph) found.add(c);
        }
      }
    }
  }
  return found;
}
