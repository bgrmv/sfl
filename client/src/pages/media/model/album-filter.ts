import type { MediaFilter } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';

/** What the album shows. All of it lives in the address, so a search can be sent as a link (S15.9). */
export interface AlbumFilter {
  season: number | 'unknown' | null;
  /** The id of a game, or `none`: photos without a game. */
  game: string | null;
  kind: 'photo' | 'video' | null;
  players: readonly string[];
  /** The slugs of the tags: an address with words, not with ids. */
  tags: readonly string[];
  match: 'all' | 'any';
  sort: 'new' | 'old';
}

export type AlbumParams = Partial<
  Record<keyof AlbumFilter | 'open', string | null>
>;

const list = (text: string | null | undefined) => [
  ...new Set((text ?? '').split(',').filter(Boolean)),
];

export function readFilter(params: AlbumParams): AlbumFilter {
  const { season, kind, match, sort } = params;
  return {
    season:
      season === 'unknown'
        ? 'unknown'
        : /^\d{4}$/.test(season ?? '')
          ? Number(season)
          : null,
    game: params.game || null,
    kind: kind === 'photo' || kind === 'video' ? kind : null,
    players: list(params.players),
    tags: list(params.tags),
    match: match === 'any' ? 'any' : 'all',
    sort: sort === 'old' ? 'old' : 'new',
  };
}

/** `null` takes a parameter out of the address: only what differs from the usual stays there. */
export function writeFilter(f: AlbumFilter): AlbumParams {
  return {
    season: f.season === null ? null : String(f.season),
    game: f.game,
    kind: f.kind,
    players: f.players.join(',') || null,
    tags: f.tags.join(',') || null,
    match: f.match === 'any' ? 'any' : null,
    sort: f.sort === 'old' ? 'old' : null,
    open: null,
  };
}

/**
 * The question to the server, or `null` when nothing can match: a tag nobody knows finds nothing
 * and must not turn into "no filter".
 */
export function toQuery(
  f: AlbumFilter,
  tagId: (slug: string) => string | undefined,
): MediaFilter | null {
  const tagIds = f.tags.map(tagId);
  const known = tagIds.filter(id => id !== undefined);
  const lost = known.length < tagIds.length;
  if (lost && (f.match === 'all' || !(known.length + f.players.length))) {
    return null;
  }
  return {
    ...(f.season === null ? {} : { season: f.season }),
    ...(f.game === 'none'
      ? { noGame: true }
      : f.game
        ? { gameId: f.game }
        : {}),
    ...(f.kind ? { kind: f.kind } : {}),
    ...(f.players.length ? { playerIds: f.players } : {}),
    ...(known.length ? { tagIds: known } : {}),
    ...(f.match === 'any' ? { match: 'any' as const } : {}),
    sort: f.sort,
  };
}

/** Who and what else is often on the photos shown, the most frequent first. */
export function alsoOn(
  media: readonly MediaDTO[],
  field: 'playerIds' | 'tagIds',
  chosen: readonly string[],
  limit = 6,
): string[] {
  const counts = new Map<string, number>();
  for (const id of media.flatMap(m => m[field])) {
    if (!chosen.includes(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);
}
