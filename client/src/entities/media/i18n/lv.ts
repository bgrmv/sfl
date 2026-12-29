import type { MediaTexts } from './en';

export const LV: MediaTexts = {
  photo: 'Foto',
  video: 'Video',
  empty: 'Fotogrāfiju vēl nav.',
  open: title => `Atvērt: ${title}`,
  play: 'Skatīties',
  stop: 'Apturēt',
  moving: 'GIF attēls',
  cannotPlay:
    'Šī pārlūkprogramma nevar atskaņot video. Atjauniniet to vai lejupielādējiet failu.',
  playIt: title => `Skatīties: ${title}`,
  close: 'Aizvērt',
  previous: 'Atpakaļ',
  next: 'Tālāk',
  at: (place, all) => `${place} no ${all}`,
  ofGame: number => `${number}. spēle`,
  onYouTube: 'Atvērt vietnē YouTube',
  download: 'Lejupielādēt',
  copy: 'Kopēt saiti',
  copied: 'Nokopēts',
  people: 'Šajā fotogrāfijā',
  tags: 'Tagi',
  all: 'Visas saraksta fotogrāfijas',
  photosCount: n => `${n} foto`,
  videosCount: n => `${n} video`,
  openAll: n => `Atvērt visu albumu: ${n}`,
};
