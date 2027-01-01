/** The ways to look at the games (S10.181); the first one opens the page. */
export const GAMES_VIEWS = ['posters', 'season', 'goals', 'table'] as const;
export type GamesView = (typeof GAMES_VIEWS)[number];

/** The season and the view of the games as they are kept in the address (S10.1). */
export function parseBoardQuery(
  params: Record<string, string | null | undefined>,
  seasons: readonly string[],
  own = seasons[0],
): { season: string; drafts: boolean; view: GamesView; upsets: boolean } {
  const season = params['season'];
  return {
    season: season && seasons.includes(season) ? season : own,
    // The drafts of the staff (S10.30); the page shows them only to who may see them
    drafts: params['drafts'] === '1',
    view: GAMES_VIEWS.find(v => v === params['view']) ?? GAMES_VIEWS[0],
    upsets: params['upsets'] === '1',
  };
}

/**
 * Query parameters for the address; the default is `null`: it leaves the address clean. With
 * another season of my own (S10.169) it is always written, so a link says it to everybody.
 */
export function boardQuery(
  season: string,
  defaultSeason: string,
  drafts = false,
  own = defaultSeason,
  view: GamesView = GAMES_VIEWS[0],
  upsets = false,
): {
  season: string | null;
  status: null;
  drafts: '1' | null;
  view: GamesView | null;
  upsets: '1' | null;
} {
  // `status: null` drops a status left in an old link
  return {
    season: season === defaultSeason && own === defaultSeason ? null : season,
    status: null,
    drafts: drafts ? '1' : null,
    view: view === GAMES_VIEWS[0] ? null : view,
    upsets: upsets ? '1' : null,
  };
}
