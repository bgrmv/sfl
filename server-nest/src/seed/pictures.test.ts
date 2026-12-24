import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webPictures } from './pictures';
import { makePng } from './png';

const png = makePng(2, 2, () => [1, 2, 3]);
const URL_A = 'https://pictures.test/a.jpg';
const URL_B = 'https://pictures.test/b.jpg';

describe('webPictures (S15.13)', () => {
  let cache: string;
  beforeEach(() => {
    cache = mkdtempSync(join(tmpdir(), 'sfl-pictures-'));
  });
  afterEach(() => rmSync(cache, { recursive: true, force: true }));

  it('asks for a picture once: the next run takes it from the disk', async () => {
    const ask = vi.fn(async () => new Response(new Uint8Array(png)));
    expect(await webPictures(cache, ask)(URL_A)).toEqual(png);
    expect(await webPictures(cache, ask)(URL_A)).toEqual(png);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('keeps neither a refusal nor a page instead of a picture', async () => {
    const ask = vi
      .fn()
      .mockResolvedValueOnce(new Response('no', { status: 404 }))
      .mockResolvedValueOnce(new Response('<html></html>'))
      .mockResolvedValueOnce(new Response(new Uint8Array(png)));
    const source = webPictures(cache, ask);
    expect(await source(URL_A)).toBeNull();
    expect(await source(URL_A)).toBeNull();
    expect(await source(URL_A)).toEqual(png);
  });

  it('does not ask a host again when the network is down', async () => {
    const ask = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const source = webPictures(cache, ask);
    expect(await source(URL_A)).toBeNull();
    expect(await source(URL_B)).toBeNull();
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
