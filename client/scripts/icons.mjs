// `node scripts/icons.mjs` draws every icon of the site from one drawing (S10.239): the mark of the
// header, dark SFL on a yellow square. The files are committed, run it again after a change here;
// scripts/icons.test.mjs fails while they differ. sharp is the one of the server.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(
  new URL('../../server-nest/package.json', import.meta.url),
)('sharp');

// --sfl-fill and --sfl-on-fill, the same in both themes
const FILL = '#ffd21f';
const INK = '#0d0c0a';

/** SFL in Oswald 700 as outlines: an icon has no fonts. The box of the letters is WIDTH × HEIGHT. */
const LETTERS =
  'M233 833Q157 833 106 806Q55 779 29 722Q3 666 0 576L153 553Q154 605 162 637Q171 669 186 683Q202 697 224 697Q252 697 260 678Q269 659 269 638Q269 588 245 554Q221 519 180 484L110 423Q64 384 32 334Q1 285 1 212Q1 109 62 54Q123 0 228 0Q293 0 332 22Q372 44 392 80Q413 115 420 154Q428 194 429 230L275 249Q274 213 270 186Q267 160 256 146Q245 131 222 131Q197 131 186 152Q174 173 174 194Q174 239 196 268Q217 296 252 327L319 386Q372 431 408 488Q445 545 445 629Q445 686 419 732Q393 779 346 806Q298 833 233 833ZM532 821V11H882V132H711V336H860V461H711V821ZM966 821V11H1145V700H1331V821Z';
const WIDTH = 1331;
const HEIGHT = 833;

const SIDE = 512;

/**
 * @param share the part of the side the letters take
 * @param round the corners: 0 where the system cuts the icon itself
 */
export function mark({ share, round = 0 }) {
  const scale = (SIDE * share) / WIDTH;
  const at = size => ((SIDE - size * scale) / 2).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}"><rect width="${SIDE}" height="${SIDE}" rx="${SIDE * round}" fill="${FILL}"/><path transform="translate(${at(WIDTH)} ${at(HEIGHT)}) scale(${scale.toFixed(5)})" fill="${INK}" d="${LETTERS}"/></svg>\n`;
}

// In a tab the letters are as large as they fit. A maskable icon may be cut to a circle of 80%.
const TAB = mark({ share: 0.84, round: 0.12 });
const APP = mark({ share: 0.72, round: 0.12 });
const WHOLE = mark({ share: 0.6 });

const png = (svg, size) => {
  const picture = sharp(Buffer.from(svg), {
    density: (72 * size * 2) / SIDE,
  }).resize(size, size);
  // An iPhone paints what is transparent black
  return (svg === WHOLE ? picture.removeAlpha() : picture)
    .png({ compressionLevel: 9 })
    .toBuffer();
};

/** An .ico with PNG pictures inside: every browser of today reads it. */
export function ico(pictures) {
  const head = Buffer.alloc(6 + 16 * pictures.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pictures.length, 4);
  let offset = head.length;
  pictures.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...pictures.map(p => p.data)]);
}

/** Every file by its path in client/src. */
export async function icons() {
  const tab = [16, 32, 48].map(async size => ({
    size,
    data: await png(TAB, size),
  }));
  return {
    'favicon.ico': ico(await Promise.all(tab)),
    'assets/icons/icon.svg': Buffer.from(TAB),
    'assets/icons/apple-touch-icon.png': await png(WHOLE, 180),
    'assets/icons/icon-192.png': await png(APP, 192),
    'assets/icons/icon-512.png': await png(APP, 512),
    'assets/icons/maskable-192.png': await png(WHOLE, 192),
    'assets/icons/maskable-512.png': await png(WHOLE, 512),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  for (const [path, data] of Object.entries(await icons()))
    writeFileSync(new URL(`../src/${path}`, import.meta.url), data);
