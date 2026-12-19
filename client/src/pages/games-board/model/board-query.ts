/** The season of the games list as it is kept in the address (S10.1). */
export function parseBoardQuery(
  params: Record<string, string | null | undefined>,
  seasons: readonly string[],
): { season: string } {
  const season = params['season'];
  return { season: season && seasons.includes(season) ? season : seasons[0] };
}

/** Query parameters for the address; the default is `null`: it leaves the address clean. */
export function boardQuery(
  season: string,
  defaultSeason: string,
): { season: string | null; status: null } {
  // `status: null` drops a status left in an old link
  return { season: season === defaultSeason ? null : season, status: null };
}
