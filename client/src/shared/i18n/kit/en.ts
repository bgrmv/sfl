export const EN = {
  loading: 'Loading…',
  options: 'Options',
  form: {
    label: 'Form:',
    /** After the outcome of a game with an injury in one half */
    hurt: 'injured in a half',
    injured: 'Injured',
    noHalf: 'no half finished',
    unknown: 'Unknown',
    noHalves: 'the halves of the transfer are not entered',
  },
  metric: {
    about: (name: string) => `About ${name}`,
    example: 'Example:',
  },
  fan: 'Fan',
  inMemory: 'In memory',
  shirt: (number: number) => `Number ${number}`,
  shirtCaptain: (number: number) => `Number ${number}, captain`,
  systems: 'Scoring system',
};

export type KitTexts = typeof EN;
