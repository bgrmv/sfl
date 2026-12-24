import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { detectImageType } from '../shared/images/image-type';

/** The bytes of a picture by its address, or `null`: the seed draws one itself then. */
export type PictureSource = (url: string) => Promise<Buffer | null>;

const TIMEOUT = 10_000;

/**
 * Sample pictures from the internet (S15.13). Each is asked for once and kept in `cache`, so the
 * next seed is the same and needs no network. After the first failure of the network a host is
 * not asked again in this run: without internet the seed does not wait for every picture.
 */
export function webPictures(
  cache: string,
  ask: typeof fetch = fetch,
): PictureSource {
  const silent = new Set<string>();
  return async url => {
    const path = join(cache, createHash('sha256').update(url).digest('hex'));
    const kept = await readFile(path).catch(() => null);
    if (kept) return kept;

    const { host } = new URL(url);
    if (silent.has(host)) return null;
    try {
      const answer = await ask(url, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!answer.ok) return null;
      const content = Buffer.from(await answer.arrayBuffer());
      if (!detectImageType(content)) return null;
      await mkdir(cache, { recursive: true });
      await writeFile(path, content);
      return content;
    } catch {
      silent.add(host);
      return null;
    }
  };
}
