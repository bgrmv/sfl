/** From this share on the disk counts as full: a deploy and a backup need room too (S9.3). */
export const DISK_SAFE_SHARE = 0.8;

export interface MediaPlanInput {
  readonly weeks: number;
  readonly photosPerGame: number;
  readonly videosPerGame: number;
  /** One photo as it was uploaded. */
  readonly originalBytes: number;
  /** All the copies of one photo together. */
  readonly copiesBytes: number;
  readonly videoBytes: number;
}

/**
 * What is kept on the server: everything; the copies of photos and the clips (the originals live
 * elsewhere); only the copies of photos (the videos are at YouTube).
 */
export type MediaStore = 'everything' | 'copies-and-clips' | 'copies';

export interface MediaPlan {
  readonly photos: number;
  readonly videos: number;
  readonly options: readonly { store: MediaStore; bytes: number }[];
}

/** The space for the photos and videos of `weeks` games, one game a week (S9.3). */
export function mediaPlan(input: MediaPlanInput): MediaPlan {
  const photos = input.weeks * input.photosPerGame;
  const videos = input.weeks * input.videosPerGame;
  const copies = photos * input.copiesBytes;
  const clips = videos * input.videoBytes;
  return {
    photos,
    videos,
    options: [
      {
        store: 'everything',
        bytes: photos * input.originalBytes + copies + clips,
      },
      { store: 'copies-and-clips', bytes: copies + clips },
      { store: 'copies', bytes: copies },
    ],
  };
}

/** The smallest disk that holds the media and everything else below the safe share. */
export const diskNeeded = (media: number, other: number): number =>
  (media + other) / DISK_SAFE_SHARE;

/** The taken share of the disk, 0..1, as `df` shows it. */
export function diskShare(disk: { used: number; free: number }): number {
  const all = disk.used + disk.free;
  return all ? disk.used / all : 0;
}
