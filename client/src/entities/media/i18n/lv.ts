import type { MediaTexts } from './en';

export const LV: MediaTexts = {
  photo: 'Foto',
  video: 'Video',
  empty: 'Fotogrāfiju vēl nav.',
  open: title => `Atvērt: ${title}`,
  play: 'Skatīties',
  playIt: title => `Skatīties: ${title}`,
  close: 'Aizvērt',
  previous: 'Atpakaļ',
  next: 'Tālāk',
  at: (place, all) => `${place} no ${all}`,
  onYouTube: 'Atvērt vietnē YouTube',
  download: 'Lejupielādēt',
  copy: 'Kopēt saiti',
  copied: 'Nokopēts',
  people: 'Šajā fotogrāfijā',
  tags: 'Tagi',
  all: 'Visas saraksta fotogrāfijas',
};
