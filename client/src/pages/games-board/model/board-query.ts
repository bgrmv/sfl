/** The season of the games list as it is kept in the address (S10.1). */
export function parseBoardQuery(
  params: Record<string, string | null | undefined>,
  seasons: readonly string[],
  own = seasons[0],
): { season: string; drafts: boolean } {
  const season = params['season'];
  return {
    season: season && seasons.includes(season) ? season : own,
    // The drafts of the staff (S10.30); the page shows them only to who may see them
    drafts: params['drafts'] === '1',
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
): { season: string | null; status: null; drafts: '1' | null } {
  // `status: null` drops a status left in an old link
  return {
    season: season === defaultSeason && own === defaultSeason ? null : season,
    status: null,
    drafts: drafts ? '1' : null,
  };
}
