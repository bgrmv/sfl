export const EN = {
  /** What a photo without a caption is called */
  photo: 'Photo',
  video: 'Video',
  empty: 'No photos yet.',
  open: (title: string) => `Open ${title}`,
  play: 'Play',
  playIt: (title: string) => `Play ${title}`,
  close: 'Close',
  previous: 'Previous',
  next: 'Next',
  at: (place: number, all: number) => `${place} of ${all}`,
  onYouTube: 'Open on YouTube',
  download: 'Download',
  copy: 'Copy link',
  copied: 'Copied',
  people: 'In this photo',
  tags: 'Tags',
  all: 'All photos of the list',
};

export type MediaTexts = typeof EN;
