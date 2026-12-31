import type { MediaAlbumsFilter, MediaFilter } from '@entities/media';
import { readGameTag, seasonLabel } from '@sfl/domain';
import type { MediaAlbum } from '@sfl/schemas';
import { dayText } from '@shared/lib/dates';

/** What the archive shows (S15.32). All of it is in the address: a link and the back button keep it. */
export interface MediaView {
  season: number | 'unknown' | null;
  /** The number of a game: of the season, or of every season. */
  game: number | null;
  of: 'games' | 'none' | null;
  kind: 'photo' | 'video' | null;
  show: 'untagged' | 'hidden' | null;
  /** The ids of the players and of the tags. */
  players: readonly string[];
  tags: readonly string[];
  match: 'all' | 'any';
  /** Days, `YYYY-MM-DD`; a whole year is the first and the last day of it. */
  from: string | null;
  to: string | null;
  sort: 'new' | 'old' | 'added';
}

export type MediaViewParams = Partial<Record<keyof MediaView, string | null>>;

export const EVERYTHING: MediaView = {
  season: null,
  game: null,
  of: null,
  kind: null,
  show: null,
  players: [],
  tags: [],
  match: 'all',
  from: null,
  to: null,
  sort: 'new',
};

const ID = /^[0-9a-f]{24}$/i;
const list = (text: string | null | undefined) => [
  ...new Set((text ?? '').split(',').filter(id => ID.test(id))),
];
const oneOf = <T extends string>(
  value: string | null | undefined,
  known: readonly T[],
): T | null => known.find(k => k === value) ?? null;

/** `2026-07-12`, and there is such a day. */
export const isDay = (text: string | null | undefined): text is string => {
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(+date) && date.toISOString().startsWith(text);
};

/** An address is typed by people: what makes no sense is left out. */
export function readView(p: MediaViewParams): MediaView {
  return {
    season:
      p.season === 'unknown'
        ? 'unknown'
        : /^20\d{2}$/.test(p.season ?? '')
          ? Number(p.season)
          : null,
    game: /^[1-9]\d{0,7}$/.test(p.game ?? '') ? Number(p.game) : null,
    of: oneOf(p.of, ['games', 'none']),
    kind: oneOf(p.kind, ['photo', 'video']),
    show: oneOf(p.show, ['untagged', 'hidden']),
    players: list(p.players),
    tags: list(p.tags),
    match: p.match === 'any' ? 'any' : 'all',
    from: isDay(p.from) ? p.from : null,
    to: isDay(p.to) ? p.to : null,
    sort: oneOf(p.sort, ['old', 'added']) ?? 'new',
  };
}

/** `null` takes a parameter out of the address: only what differs from the usual stays there. */
export function writeView(v: MediaView): Required<MediaViewParams> {
  return {
    season: v.season === null ? null : String(v.season),
    game: v.game === null ? null : String(v.game),
    of: v.of,
    kind: v.kind,
    show: v.show,
    players: v.players.join(',') || null,
    tags: v.tags.join(',') || null,
    match: v.match === 'any' ? 'any' : null,
    from: v.from,
    to: v.to,
    sort: v.sort === 'new' ? null : v.sort,
  };
}

export const toQuery = (v: MediaView): MediaAlbumsFilter => ({
  ...(v.season === null ? {} : { season: v.season }),
  ...(v.game === null ? {} : { gameNumber: v.game }),
  ...(v.of ? { noGame: v.of === 'none' } : {}),
  ...(v.kind ? { kind: v.kind } : {}),
  ...(v.show === 'untagged' ? { untagged: true } : {}),
  ...(v.show === 'hidden' ? { status: 'hidden' as const } : {}),
  ...(v.players.length ? { playerIds: v.players } : {}),
  ...(v.tags.length ? { tagIds: v.tags } : {}),
  ...(v.match === 'any' ? { match: 'any' as const } : {}),
  ...(v.from ? { from: v.from } : {}),
  ...(v.to ? { to: v.to } : {}),
  sort: v.sort,
});

/** The whole album, whatever the filters are: its order is changed only as a whole. */
export const albumQuery = ({
  gameId,
  day,
  season,
}: MediaAlbum): MediaFilter => ({
  all: true,
  sort: 'old',
  ...(gameId
    ? { gameId }
    : day
      ? { noGame: true, from: day, to: day }
      : { noGame: true, undated: true, season: season ?? 'unknown' }),
});

/** The year of the two days when they are its first and last ones. */
export function yearOf({ from, to }: MediaView): number | null {
  const year = from?.slice(0, 4);
  return year && from === `${year}-01-01` && to === `${year}-12-31`
    ? Number(year)
    : null;
}

export const wholeYear = (year: number | null) => ({
  from: year ? `${year}-01-01` : null,
  to: year ? `${year}-12-31` : null,
});

/**
 * What is written in the field of the game: `43`, or with its season, `26-27 43`. `null`: neither.
 */
export function readGame(
  text: string,
): Partial<Pick<MediaView, 'season' | 'game'>> | null {
  if (!text.trim()) return { game: null };
  const found = readGameTag(text);
  return (
    found && {
      ...(found.season ? { season: found.season } : {}),
      game: found.number ?? null,
    }
  );
}

export interface ViewChip {
  id: string;
  label: string;
  /** The id of a player: the label is a name. */
  person?: string;
  off: Partial<MediaView>;
}

/** What is chosen, one by one: each is taken off by itself. */
export function chipsOf(
  v: MediaView,
  names: { player: (id: string) => string; tag: (id: string) => string },
): ViewChip[] {
  const chip = (id: string, label: string, off: Partial<MediaView>) => ({
    id,
    label,
    off,
  });
  const year = yearOf(v);
  return [
    ...(v.season === null
      ? []
      : [
          chip(
            'season',
            v.season === 'unknown'
              ? 'Year unknown'
              : `Season ${seasonLabel(v.season)}`,
            { season: null },
          ),
        ]),
    ...(v.game === null
      ? []
      : [chip('game', `Game ${v.game}`, { game: null })]),
    ...(year ? [chip('year', `Year ${year}`, wholeYear(null))] : []),
    ...(v.from && !year
      ? [chip('from', `From ${dayText(v.from)}`, { from: null })]
      : []),
    ...(v.to && !year ? [chip('to', `To ${dayText(v.to)}`, { to: null })] : []),
    ...(v.of
      ? [chip('of', v.of === 'none' ? 'No game' : 'Of games', { of: null })]
      : []),
    ...(v.kind
      ? [
          chip('kind', v.kind === 'photo' ? 'Photos' : 'Videos', {
            kind: null,
          }),
        ]
      : []),
    ...(v.show
      ? [
          chip('show', v.show === 'hidden' ? 'Hidden' : 'Without tags', {
            show: null,
          }),
        ]
      : []),
    ...v.players.map(id => ({
      ...chip(`player:${id}`, names.player(id), {
        players: v.players.filter(x => x !== id),
      }),
      person: id,
    })),
    ...v.tags.map(id =>
      chip(`tag:${id}`, `#${names.tag(id)}`, {
        tags: v.tags.filter(x => x !== id),
      }),
    ),
  ];
}

/** The season an album stands under in the list. */
export const seasonOfAlbum = ({ season }: MediaAlbum): string =>
  season ? `Season ${seasonLabel(season)}` : 'Year unknown';
