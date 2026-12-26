// `node scripts/latvian-fonts.mjs` cuts the 22 letters that Latvian adds to the Latin alphabet
// out of the `latin-ext` files of @fontsource into src/assets/fonts (S10.200). One weight of
// Inter takes 35 kB for the whole latin-ext and 3 kB for these. Run it after an update of the
// fonts: scripts/fonts.test.mjs fails while the files differ from the package.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

export const LATVIAN = 'ĀČĒĢĪĶĻŅŠŪŽāčēģīķļņšūž';

/** The weights of the site, as in src/assets/styles/fonts.scss. */
export const FONT_WEIGHTS = {
  inter: [400, 500, 600, 700],
  oswald: [500, 600, 700],
};

const DIR = new URL('../src/assets/fonts/', import.meta.url);

export const latvianFile = (font, weight) =>
  new URL(`${font}-latvian-${weight}-normal.woff2`, DIR);

export function latvianSubset(font, weight) {
  const source = new URL(
    `../node_modules/@fontsource/${font}/files/${font}-latin-ext-${weight}-normal.woff2`,
    import.meta.url,
  );
  return subsetFont(readFileSync(source), LATVIAN, { targetFormat: 'woff2' });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(DIR, { recursive: true });
  for (const [font, weights] of Object.entries(FONT_WEIGHTS)) {
    for (const weight of weights) {
      const file = await latvianSubset(font, weight);
      writeFileSync(latvianFile(font, weight), file);
      console.log(`${font} ${weight}: ${file.length} bytes`);
    }
    // The licence travels with the files (OFL 1.1, condition 2)
    writeFileSync(
      new URL(`${font}-OFL.txt`, DIR),
      readFileSync(
        new URL(`../node_modules/@fontsource/${font}/LICENSE`, import.meta.url),
      ),
    );
  }
}
