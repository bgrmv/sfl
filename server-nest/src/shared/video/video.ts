import type { FileHandle } from 'node:fs/promises';

import type { VideoFacts } from './facts';
import { readMp4 } from './mp4';
import { isEbml, readWebm } from './webm';

export { VideoRefused } from './facts';

export const VIDEO_TYPES = { mp4: 'video/mp4', webm: 'video/webm' } as const;
export type VideoFormat = keyof typeof VIDEO_TYPES;

/** The bytes decide what the file is, not its name (S15.20, S15.23). */
export async function readVideo(
  file: FileHandle,
  size: number,
): Promise<VideoFacts & { format: VideoFormat }> {
  const head = Buffer.alloc(4);
  await file.read(head, 0, 4, 0);
  return isEbml(head)
    ? { ...(await readWebm(file, size)), format: 'webm' }
    : { ...(await readMp4(file, size)), format: 'mp4' };
}
