import { plural } from '@shared/i18n';

export const EN = {
  /** What a photo without a caption is called */
  photo: 'Photo',
  video: 'Video',
  empty: 'No photos yet.',
  open: (title: string) => `Open ${title}`,
  play: 'Play',
  stop: 'Stop',
  /** The mark of a photo that moves */
  moving: 'GIF',
  cannotPlay:
    'This browser cannot play the video. Update the browser or download the file.',
  playIt: (title: string) => `Play ${title}`,
  close: 'Close',
  previous: 'Previous',
  next: 'Next',
  at: (place: number, all: number) => `${place} of ${all}`,
  /** In the words that tell a photo to who does not see it (S15.24) */
  ofGame: (number: number) => `game ${number}`,
  onYouTube: 'Open on YouTube',
  download: 'Download',
  copy: 'Copy link',
  copied: 'Copied',
  people: 'In this photo',
  peopleOfVideo: 'In this video',
  nobody: 'Nobody is marked',
  tags: 'Tags',
  all: 'All photos of the list',
  /** The number of photos and of videos in the album of a game, for a screen reader */
  photosCount: (n: number) =>
    `${n} ${plural('en', n, { one: 'photo', other: 'photos' })}`,
  videosCount: (n: number) =>
    `${n} ${plural('en', n, { one: 'video', other: 'videos' })}`,
  openAll: (n: number) => `Open the whole album, ${n}`,
};

export type MediaTexts = typeof EN;
