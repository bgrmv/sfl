import { DISK_SAFE_SHARE, diskNeeded, type MediaStore } from '@sfl/domain';
import type { ServerStatus } from '@sfl/schemas';

const GB = 1024 ** 3;

export interface HostPlan {
  readonly name: string;
  readonly disk: number;
  readonly price: string;
}

/** The plans of mvps.net by the disk, from its panel on 2026-12-24. */
export const HOST_PLANS: readonly HostPlan[] = [
  { name: 'P-BASIC', disk: 75 * GB, price: '€10.89' },
  { name: 'POWER', disk: 100 * GB, price: '€22.99' },
  { name: 'EXTRA', disk: 125 * GB, price: '€35.09' },
  { name: 'SUPER', disk: 150 * GB, price: '€47.19' },
  { name: 'ULTRA', disk: 200 * GB, price: '€59.29' },
  { name: 'MEGA', disk: 250 * GB, price: '€83.49' },
  { name: 'MAX', disk: 300 * GB, price: '€119.79' },
];

export const STORE_NAMES: Record<MediaStore, string> = {
  everything: 'Originals, copies and clips on the server',
  'copies-and-clips': 'Copies and clips on the server, originals elsewhere',
  copies: 'Copies on the server, videos on YouTube',
};

/** Fewer photos than this say nothing about the usual size of one. */
const ENOUGH_PHOTOS = 20;

export interface PhotoSize {
  readonly original: number;
  readonly copies: number;
}

/** The mean photo of the album, or `null` while there are too few to say. */
export function photoSize(media: ServerStatus['media']): PhotoSize | null {
  const { files, bytes } = media.originals;
  if (files < ENOUGH_PHOTOS) return null;
  return { original: bytes / files, copies: media.copies.bytes / files };
}

/** Where the files fit: the disk of today, the smallest plan with room, or none of them. */
export function placeFor(
  bytes: number,
  disk: ServerStatus['disk'],
): { fits: boolean; share: number; plan: HostPlan | null } {
  const share = (disk.used + bytes) / (disk.used + disk.free || 1);
  const fits = share <= DISK_SAFE_SHARE;
  const needed = diskNeeded(bytes, disk.used);
  return {
    fits,
    share,
    plan: fits ? null : (HOST_PLANS.find(p => p.disk >= needed) ?? null),
  };
}
