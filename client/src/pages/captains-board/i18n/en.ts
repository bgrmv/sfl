import { plural } from '@shared/i18n';

export const EN = {
  title: 'Captains',
  lead: (n: number) =>
    `${n} ${plural('en', n, { one: 'captain', other: 'captains' })} led a team · only published games count`,
  /** The former look of the page explains the word too */
  leadLong: (n: number) =>
    `${n} ${plural('en', n, { one: 'captain', other: 'captains' })} · a captain picks the team in the draft and leads it · only published games count`,
  compare: 'Compare',
  view: 'View',
  views: { cards: 'Cards', table: 'Table', calendar: 'Calendar' },
  next: {
    title: (day: string) => `Next Saturday · ${day}`,
    tournament: 'Captains tournament',
    stage: (game: number, games: number) =>
      `Game ${game} of ${games} of the regular stage`,
    playoff: 'Play-off',
    regularTitle: (game: number, games: number) =>
      `Next Saturday · regular stage, game ${game} of ${games}`,
    playoffTitle: 'Next Saturday · play-off',
    champion: (name: string) => `${name} wins the captains tournament`,
    unknown: (names: string) =>
      `Names of the calendar that match no player: ${names}. Their games are not suggested.`,
    pairs: 'Suggested captains of the next Saturday',
    versus: 'vs',
    pairsHint:
      'The pairs of the calendar go first, in its order; the drafts are chosen so that as few captains as possible play the same draft twice in a row. The organizer picks one in the match wizard, where the captains who did not come are left out.',
  },
  oneSeason: 'One season at a time',
  oneSeasonText: 'Pick a season to see who met whom as captains.',
  show: (season: string) => `Show ${season}`,
  loadingGames: 'Loading games…',
  nobody: 'No captains',
  nobodyText: 'Nobody captained a published game in this season.',
  calendar: {
    title: (season: string) => `Calendar of the tournament, ${season}`,
    failed: 'The games did not load',
    failedText: 'The calendar is made from the games. Try again in a minute.',
    approximate: 'Approximate, it changes every week.',
    approximateText:
      'The games to come are a forecast from the games played, not a schedule: they have an order, not a date. A skipped week or another pair moves the queue.',
    skipped: (days: string) => `No game on ${days}.`,
    left: (saturdays: number, games: number, withPlayoff: boolean) =>
      `Saturdays left in the season: ${saturdays}. Games left in the tournament: ${games}${withPlayoff ? ', the play-off included' : ''}.`,
    short: (n: number) =>
      `Not enough Saturdays for ${n} ${plural('en', n, { one: 'game', other: 'games' })}.`,
    caption:
      'Games of the captains tournament in order: the played ones with the result, then the forecast',
    game: 'Game',
    result: 'Result',
    late: 'may not fit',
    planned: 'calendar',
    forecast: 'forecast',
    thenPlayoff: (games: number) =>
      `Then the play-off, games: ${games}. Its pairs depend on the places after the regular stage.`,
    hint: 'Calendar: the pair is in the calendar of the organizer. Forecast: the captains who met the least. May not fit: there are fewer Saturdays than games.',
  },
  ranking: {
    title: (season: string) => `Who wins more, ${season}`,
    titleLong: (season: string) => `Captains ranking by win rate, ${season}`,
    loading: 'Loading captains…',
    noMatch: 'No captains match',
    noMatchText: 'No captain of this season fits the filters.',
    clear: 'Clear filters',
    none: 'No captains yet',
    noneText: (next: string) =>
      `Captains appear here after the first published game. ${next}`,
    allGames: 'Games of the league',
    caption: 'Captains ranking',
    captain: 'Captain',
    winRate: 'Win rate',
    bestStreak: 'Best streak',
    /** The line of a card: "win rate · 5 games as captain" */
    ledShort: (n: number) =>
      `win rate · ${n} ${plural('en', n, { one: 'game', other: 'games' })} as captain`,
    /** "1st draft 3 · 2nd draft 2 · +/− +4" */
    drafts: (first: number | null, second: number | null, pm: string) =>
      `1st draft ${first} · 2nd draft ${second} · +/− ${pm}`,
    streak: (n: number) => `Best streak ${n}`,
    hint: 'Win rate = wins divided by the games the captain led. Captains with fewer than 5 games are listed after the rest. Every number is of the games the captain led; the drafts and +/− are kept by season.',
    byWinRate: 'Captains by win rate',
    fewer: (n: number) => `Fewer than ${n} games as captain`,
    record: (won: number, draws: number, lost: number) =>
      `${won} won, ${draws} drawn, ${lost} lost`,
    /** Read after the percent */
    won: 'won',
  },
  /** The names of the numbers in the list of filters */
  fields: {
    games: 'Games',
    wins: 'Wins',
    draws: 'Draws',
    losses: 'Losses',
    winRate: 'Win rate %',
    first: '1st draft games',
    second: '2nd draft games',
  },
  pairs: {
    title: (season: string) => `Head to head, ${season}`,
    met: (closed: number, total: number, games: number) =>
      `Pairs that have met in the regular stage (the first ${games} games): ${closed} of ${total}.`,
    entrants: (n: number, playoff: number) =>
      `Entrants: ${n}; ${playoff ? `the best ${playoff} go to the play-off` : 'the one with more wins is the champion'}.`,
    caption: 'Each pair of captains once: the record of the captain of the row',
    captionAll: 'Record of each captain against every other captain',
    toPlay: 'to play',
    list: 'Pairs that have met',
    hint: 'Won–drawn–lost by the captain on the left, by the score of the regular stage. Yellow: the left one leads; red outline: the other one.',
    hintAll:
      'Record of the captain of the row against the captain of the column, wins–draws–losses, by the score of the regular stage. Yellow: the row leads, the brighter the clearer. Outlined: the row trails. A dot: the pair has not met yet.',
  },
  playoff: {
    title: 'Play-off',
    /** A side that is not known yet, on the former bracket */
    undecided: 'TBD',
    today: 'Play-off, if the regular stage ended today',
    winner: 'Winner',
    champion: 'Champion',
    hint: 'After the regular stage the 8 best by win rate play quarterfinals, semifinals and the final, one game each: 1–8, 4–5, 2–7, 3–6. A draw sends the higher seed on.',
  },
};

export type CaptainsTexts = typeof EN;
