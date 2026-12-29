import { plural } from '@shared/i18n';

export const EN = {
  title: 'Compare',
  lead: 'Two players side by side: numbers, form, and the games they played with and against each other.',
  swap: 'Swap',
  copy: 'Copy link',
  copied: 'Copied',
  notCopied:
    'The browser did not let it be copied: take the link from the address bar.',
  style: 'Style of play',
  styleHint:
    'The edge is the best of the league. Per game; presence is the share of the league games.',
  who: 'Who to compare',
  modes: { players: 'Players', captains: 'Captains' },
  /** Over the two lists of names */
  side: {
    players: (letter: string) => `Player ${letter}`,
    captains: (letter: string) => `Captain ${letter}`,
  },
  /** `season` is empty for the whole career */
  absent: (names: string, season: string, captains: boolean) =>
    `${names}: ${captains ? 'no games as captain' : 'no games'} in ${season || 'any season'}, so somebody else is shown.`,
  numbers: 'Numbers',
  captainResults: 'Results as captain',
  caption: {
    players: 'Numbers of two players',
    captains: 'Results of two captains',
  },
  accentHint:
    'The leader of each row is in accent; equal numbers have no leader.',
  form: 'Form',
  captainForm: 'Form as captain',
  together: 'Together and against each other',
  captainsMeet: 'Captains against each other',
  against: 'Against each other',
  oneTeam: 'In one team',
  winsOf: (name: string) => `${name} wins`,
  wins: 'Wins',
  draws: 'Draws',
  games: 'Games',
  losses: 'Losses',
  lastGames: 'Last games',
  lastHint:
    'By the score of the game; the team of the one on the left goes first. A game where one of the two changed the team is not counted.',
  wonBy: (name: string) => `${name} won`,
  draw: 'Draw',
  sameTeam: {
    won: 'In one team, won',
    draw: 'In one team, draw',
    lost: 'In one team, lost',
  },
  twoNeeded: {
    players: 'Two players are needed',
    captains: 'Two captains are needed',
  },
  twoNeededText:
    'Players appear in the lists once they have published games in the season. Try another season.',
  failed: 'This block did not load',
  failedText: 'The server did not answer. Try again in a minute.',
  again: 'Try again',
  rows: {
    gamesAsCaptain: 'Games as captain',
    winRate: 'Win rate',
    winRateFirst: 'Win rate, 1st draft',
    winRateSecond: 'Win rate, 2nd draft',
    goalsFor: 'Goals for, per game',
    goalsAgainst: 'Goals against, per game',
    goalDifference: 'Goal difference',
    bestStreak: 'Best win streak',
  },
  bars: {
    measure: 'Measure',
    /** Read after the number */
    better: 'better',
    noGames: 'no games',
    level: 'level',
    less: 'less is better',
    hint: 'The better number has a line under it.',
    below: 'An empty bar is a number below zero.',
  },
  /** The outcome in words; `points` and `goals` are a number with its word: "2 points" */
  summary: {
    level: 'Level on points and goals.',
    byGoals: (name: string, goals: string) =>
      `Level on points, ${name} leads by ${goals}.`,
    byPoints: (name: string, points: string) =>
      `${name} leads by ${points}, level on goals.`,
    both: (name: string, points: string, goals: string) =>
      `${name} leads by ${points} and ${goals}.`,
    split: (first: string, points: string, second: string, goals: string) =>
      `${first} leads by ${points}, ${second} by ${goals}.`,
    perGame: (name: string) => `${name} makes more points per game.`,
    /** One of those with few games, for `few` */
    has: (name: string, games: number) =>
      `${name} has ${games ? `${games} ${plural('en', games, { one: 'game', other: 'games' })}` : 'no games'}`,
    few: (people: string, captains: boolean) =>
      `${people}${captains ? ' as captain' : ''}: too early to judge.`,
    sameRate: (rate: string) => `Level on win rate as captain: ${rate} each.`,
    rate: (name: string, rate: string, other: string) =>
      `${name} wins more often as captain: ${rate} against ${other}.`,
    notMet: 'They have not met as captains.',
    levelMeetings: (games: number) =>
      `Level against each other in ${games} ${plural('en', games, { one: 'game', other: 'games' })}.`,
    leadsMeetings: (name: string, won: number, lost: number) =>
      `${name} leads ${won}–${lost} against each other.`,
  },
  systems: {
    title: 'Two systems, side by side',
    lead: 'What is counted in each rating. Most of the points are the same; the difference is the result of the game and own goals.',
    onlyDifferences: 'Show only differences',
    ancientDefault: 'Ancient (default)',
    ancientText:
      'Points of the player only; the result of the game does not change them.',
    read: 'Read how points work',
    positionalText:
      'Adds a bonus or a penalty for the result, depending on the position. It exists from the season S26/27 only: earlier seasons had no positions and are counted in the ancient system alone.',
    now: 'Scoring in the tables:',
    caption: 'Metrics of the two rating systems',
    metric: 'Metric',
    tag: 'Tag',
    same: 'same',
    differs: 'differs',
    tryIt: 'Try it: the same game in both systems',
    position: 'Position',
    resultOfGame: 'Result of the game',
    results: { won: 'Win', draw: 'Draw', lost: 'Loss' },
    game: {
      won: '1 assist, no goals. The team won.',
      draw: '1 assist, no goals. The game was a draw.',
      lost: '1 assist, no goals. The team lost.',
    },
    own: 'Points of the player',
    bonus: 'Result',
    total: 'Total',
    rows: {
      foot: 'Goal by foot',
      head: 'Goal by head',
      penalty: 'Penalty',
      penaltyHead: 'Penalty after a header',
      assist: 'Assist',
      assistHead: 'Assist before a goal by head',
      own: 'Own goal',
      ownHead: 'Own goal after a header',
      result: (position: string) => `Win / loss, ${position}`,
      draw: 'Draw, any position',
    },
  },
};

export type CompareTexts = typeof EN;
