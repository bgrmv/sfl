import type { KitTexts } from './en';

export const LV: KitTexts = {
  loading: 'Notiek ielāde…',
  options: 'Varianti',
  form: {
    label: 'Forma:',
    hurt: 'trauma vienā no puslaikiem',
    injured: 'Trauma',
    noHalf: 'nav pabeigts neviens puslaiks',
    unknown: 'Nav zināms',
    noHalves: 'nav pierakstīts, kurā komandā viņš spēlēja katrā puslaikā',
  },
  metric: {
    about: name => `Ko nozīmē „${name}”`,
    example: 'Piemērs:',
  },
  fan: 'Līdzjutējs',
  inMemory: 'Gaišā piemiņā',
  shirt: number => `Numurs ${number}`,
  shirtCaptain: number => `Numurs ${number}, kapteinis`,
  systems: 'Punktu sistēma',
};
