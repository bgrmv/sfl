import { plural } from '@shared/i18n';

export const EN = {
  path: 'Breadcrumb',
  games: 'Games',
  failed: 'The game did not load',
  failedText: 'The server did not answer. Try again in a minute.',
  again: 'Try again',
  lead: (date: string, season: string) => `${date} · Season ${season}`,
  wizard: 'Open in the wizard',
  edit: 'Edit',
  notPlayed: (a: string, b: string) =>
    `Not played yet: ${a} and ${b} are the captains.`,
  allGames: 'All games',
  unpublished:
    'Not published: it does not count in the ratings. Visitors do not see this game.',
  empty: 'Empty game',
  emptyText: 'Nothing is filled in yet. Visitors do not see this game.',
  weekOff: 'No game this week',
  weekOffText: 'No game was played this Saturday.',
  notFound: 'Game not found',
  notFoundText: 'This Saturday has no game yet.',
  drafts: ['1st draft', '2nd draft'],
  halves: ['1st half', '2nd half'],
  why: (name: string) => `Why ${name}`,
  sections: {
    facts: 'What stands out',
    forecast: 'Forecast',
    reality: 'Forecast and reality',
    course: 'How it went',
    score: 'Course of the score',
    kinds: 'Goals by kind',
    duel: 'Captains duel',
    map: 'Line-up map',
    squads: 'Draft and squads',
    story: 'Story of the game',
    tags: 'Tags',
    fans: (n: number) => `Fans · ${n}`,
    media: 'Photo and video',
    comments: 'Comments',
  },
  friendly:
    'A friendly game: its goals, points and results do not count in the league.',
  noOrder: 'The order of goals is not recorded for this game.',
  mapHint:
    'The beach pitch in Jūrmala: the sea is on the north side, the dunes on the south side.',
  players: (n: number) =>
    `${n} ${plural('en', n, { one: 'player', other: 'players' })}`,
  captain: 'Captain',
  /** The number of the choice at the draft */
  pick: (n: number) => `pick ${n}`,
  fan: 'Fan',
  invited: 'Invited',
  photos: 'All photos of the game',
  writtenBy: (name: string) => `Written by ${name}`,
  less: 'Show less',
  whole: 'Read the whole story',

  /** The rows of the chart: one or two words, 80 px on a phone */
  kinds: {
    goal: 'Goal',
    head: 'Header',
    penalty: 'Penalty',
    own: 'Own goal',
  },
  /** In the feed, after the author */
  kind: {
    goal: 'goal',
    head: 'header',
    penalty: 'penalty',
    own: 'own goal',
  },
  /** The goals of a player when their order is not known */
  scored: {
    foot: (n: number) =>
      `${n} ${plural('en', n, { one: 'goal', other: 'goals' })}`,
    head: (n: number) =>
      `${n} ${plural('en', n, { one: 'header', other: 'headers' })}`,
    penalty: (n: number) =>
      `${n} ${plural('en', n, { one: 'penalty', other: 'penalties' })}`,
    own: (n: number) =>
      `${n} ${plural('en', n, { one: 'own goal', other: 'own goals' })}`,
  },
  facts: {
    comeback: (score: string) => `Comeback from ${score}`,
    leadChanged: (n: number) =>
      `The lead changed ${n} ${plural('en', n, { one: 'time', other: 'times' })}`,
    inRow: (n: number) =>
      `${n} ${plural('en', n, { one: 'goal', other: 'goals' })} in a row`,
    cleanSheet: 'Clean sheet',
  },
  injury: {
    1: 'Injured in the 1st half',
    2: 'Injured at half-time or in the 2nd half',
  },
  firstGoal: 'First goal',
  winningGoal: 'Winning goal',
  /** Before the names: who gave the assist, or who took part in an own goal */
  assist: 'assist',
  assists: 'assists',
  with: 'with',
  afterHeader: (kind: string) => `${kind} after a header`,
  lastTouch: 'last touch',
  fouled: 'fouled',
  legend: {
    goal: 'Goal',
    head: 'Header ×2',
    headText: 'counts double everywhere',
    penalty: 'Penalty',
    assist: 'Assist',
    penaltyText: '+1, after a header +2',
    assistText:
      '+1 for the assister, ×2 before a header; also for the last touch before an own goal and for the fouled player',
    own: 'Own goal',
    ownText:
      'counts for the opponent, −1 for the author; after a header both double',
    ownTextAncient:
      'counts for the opponent, no points for the author; after a header it counts double',
  },
  scoredWinning: 'scored the winning goal',
  leader: {
    goals: 'Leader by goals',
    assists: 'Leader by assists',
    both: 'Leader by goals and by assists',
  },
  /** Which half the player played for this team */
  transfer: ['Transfer · 1st half here', 'Transfer · 2nd half here'],
};

export type GamePageTexts = typeof EN;
