export const EN = {
  label: 'Suggested captains of the next Saturday',
  draft1: '1st draft',
  draft2: '2nd draft',
  /** After the record "2–0–1" */
  asCaptain: 'as captain',
  firstGame: 'First game as captain',
  /** After "Andy 1–0–2 Boris" */
  thisSeason: 'this season',
  spare: 'If one of them does not come:',
  rounds: {
    Quarterfinals: 'Quarterfinals',
    Semifinals: 'Semifinals',
    Final: 'Final',
  },
  same: 'Same captain',
  notMet: (a: string, b: string) => `${a} and ${b} have not met`,
  against: (a: string, b: string, won: number, draws: number, lost: number) =>
    `${a} against ${b}: ${won} wins, ${draws} draws, ${lost} losses`,
};

export type CaptainsNextTexts = typeof EN;
