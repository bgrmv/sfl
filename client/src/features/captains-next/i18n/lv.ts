import type { CaptainsNextTexts } from './en';

export const LV: CaptainsNextTexts = {
  label: 'Ieteiktie nākamās sestdienas kapteiņi',
  draft1: '1. drafts',
  draft2: '2. drafts',
  asCaptain: 'kā\u00A0kapteinim',
  firstGame: 'Pirmā spēle kā kapteinim',
  thisSeason: 'šajā sezonā',
  spare: 'Ja kāds no viņiem neatnāks:',
  rounds: {
    Quarterfinals: 'Ceturtdaļfināli',
    Semifinals: 'Pusfināli',
    Final: 'Fināls',
  },
  same: 'Tas pats kapteinis',
  notMet: (a, b) => `${a} un ${b} vēl nav tikušies`,
  against: (a, b, won, draws, lost) =>
    `${a} pret ${b}: uzvaras – ${won}, neizšķirti – ${draws}, zaudējumi – ${lost}`,
};
