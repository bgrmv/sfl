export const EN = {
  photo: 'Photo',
  square: 'The square that will be shown',
  hint: (mb: number) => `JPG, PNG or WebP, up to ${mb} MB. Everybody sees it.`,
  zoom: 'Zoom',
  x: 'Left – right',
  y: 'Up – down',
  saving: 'Saving…',
  save: 'Save the photo',
  remove: 'Remove the photo',
  tooBig: (mb: number) => `The photo is over ${mb} MB`,
  broken:
    'This file cannot be shown as a photo. Save a photo of an iPhone (HEIC) as JPEG',
};

export type AvatarTexts = typeof EN;
