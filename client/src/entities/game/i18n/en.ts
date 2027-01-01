import { plural } from '@shared/i18n';

export const EN = {
  /** Beside the name of the author: "Kris (own goal)", "Kris ×3 (2 header, pen.)" */
  scorers: { own: 'own goal', head: 'header', penalty: 'pen.' },
  comeback: (score: string) => `Comeback from ${score}`,
  draw: 'Draw',
  cleanSheet: 'Clean sheet',
  /** The label of a look (S10.230); a plain game has none. */
  looks: { 'new-year': 'New Year game' },
  noMvp: 'No MVP',
  stages: {
    next: {
      label: 'Next',
      hint: 'The next game day: the game is not created yet',
    },
    later: {
      label: 'No game yet',
      hint: 'A Saturday after the next one: the game is not created yet',
    },
    missing: {
      label: 'No record',
      hint: 'A passed Saturday without a saved game',
    },
    draft: {
      label: 'Draft',
      hint: "Being filled; the creator's Confirm sends it to review",
    },
    review: {
      label: 'On review',
      hint: 'Waits for the confirmation of another person, which publishes it',
    },
    published: {
      label: 'Published',
      hint: 'Counts in the ratings; revoke it to change it',
    },
    skipped: {
      label: 'Skipped',
      hint: 'No game this week: outside every rating',
    },
  },
  /** What the stage asks of the reader */
  mine: { turn: 'Your turn', finish: 'To finish' },
  duel: {
    compared: (a: string, b: string) => `${a} and ${b} compared`,
    measure: 'Measure',
    points: 'Points',
    captainPoints: 'Captain points',
    captainGames: 'Games as captain',
    winRate: 'Win rate as captain',
    record: 'W · D · L',
    form: 'Form',
    streak: 'Best win streak',
    level: 'Level on captain points over all time',
    leads: (name: string, points: number) =>
      `${name} leads by ${points} captain ${plural('en', points, { one: 'point', other: 'points' })} over all time`,
    newcomer: (name: string) =>
      `${name} has no published games before this one.`,
    met: (times: number, draws: number) =>
      `Met ${times} ${plural('en', times, { one: 'time', other: 'times' })} as captains, draws ${draws}`,
    firstMeeting: 'First meeting of the two as captains.',
    hint: 'By the published games before this one. The better value is bold and yellow with a line under it. Captain points are the points a player made in the games where he led a team.',
  },
  forecast: {
    expected: 'Expected before the game',
    real: 'Real, by the points of the teams',
    hint: 'An estimate, not a bet: the strength of the players by the previous season and the games of this one before it. Equal squads are 50%.',
    points: (a: string, b: string) => `Expected points: ${a} and ${b}`,
    made: (a: string, b: string) => `Points made: ${a} and ${b}`,
    upset: 'Unexpected win',
    upsetText: (percent: string) =>
      `The forecast by Ancient gave the winner ${percent}.`,
    squadsTitle: 'The squads before the game',
    measure: 'Measure',
    gap: (n: string) => `gap ${n}`,
    squads: {
      points: 'Expected points',
      goals: 'Goals scored',
      conceded: 'Goals conceded',
      plusMinus: 'Plus-minus',
      balance: 'Balance',
    },
    squadsHint:
      'Per game, by the same games as the forecast: points and goals are of the whole team, the rest is the average of its players. The better value is bold and yellow with a line under it; fewer goals conceded is better.',
  },
};

export type GameTexts = typeof EN;
