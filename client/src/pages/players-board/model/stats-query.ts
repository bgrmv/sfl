/**
 * The state of the statistics page (S10.30, docs/specs/statistics.md): what the address
 * keeps and how one choice changes another. Order: the mode and the games «from … to …»
 * choose the games, the games decide whether the positional system exists, the system
 * gives the numbers.
 */
import { FIRST_SEASON, seasonLabel, seasonOf } from '@sfl/domain';
import {
  hasPositionalSystem,
  positionCode,
  POSITION_DETAILS,
  POSITION_ROLES,
} from '@sfl/schemas';
import { ALL_TIME, type RatingSystem, type SeasonKey } from '@entities/player';
import type { Preferences } from '@sfl/schemas';
import type { Sort } from '@shared/lib/table-query';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { dayText } from '@shared/lib/dates';
import { STATS_TEXTS } from '../i18n';

export type Scope = 'season' | 'career';
export type Values = 'total' | 'game';
export type View = 'table' | 'cards';

/** A round: the season (its end year) and the week. */
export interface Round {
  season: number;
  number: number;
}

/** A published game of the league, as the answer lists them for the pickers. */
export interface RoundOption extends Round {
  date: string;
  /** A draft, listed only for those who confirm games. */
  draft?: boolean;
}

export interface StatsQuery {
  scope: Scope;
  season: number;
  /** The first game counted; `null`: from the first game of the mode. */
  from: Round | null;
  /** The last game counted; `null`: up to the last game of the mode. */
  to: Round | null;
  system: RatingSystem;
  values: Values;
  /** Players with fewer games are left out (per game needs a sample). */
  min: number;
  /** The main position filter: a role (`DEF`), a code with a side (`DS`) or `None`. */
  role: string | null;
  /** Only who played lately; on by default (owner 2026-12-22), `active=0` shows everyone. */
  active: boolean;
  /** Only who captained a game of the period (the games decide, not a flag of the card). */
  captains: boolean;
  /** Count the drafts too: a preview for those who confirm games, never the ranking. */
  drafts: boolean;
  q: string;
  sort: Sort | null;
  view: View;
}

export const LAST_WEEK = 53;
/** The values of the position filter of the wizard (S10.113): a role, a code with a side, None. */
const POSITIONS: readonly string[] = [
  ...POSITION_ROLES.map(r => r.code),
  ...POSITION_DETAILS.map(d => d.short),
  'None',
];
/** Per game without a sample puts one lucky game first. */
export const PER_GAME_MIN = 5;

export function defaults(today: Date): StatsQuery {
  return {
    scope: 'season',
    season: seasonOf(today),
    from: null,
    to: null,
    system: 'Ancient',
    values: 'total',
    min: 0,
    role: null,
    active: true,
    captains: false,
    drafts: false,
    q: '',
    sort: null,
    view: 'table',
  };
}

/**
 * What an empty address means for this person (S10.169): the preferences and the chosen system
 * over the defaults of the site.
 */
export function personalDefaults(
  { season, lastSeason, values, view }: Preferences,
  system: RatingSystem,
  today: Date,
  /** What the site opens for who chose no view: a phone gets the list (S10.189). */
  siteView: View = 'table',
): StatsQuery {
  const d = defaults(today);
  const last =
    season === 'last' &&
    lastSeason !== undefined &&
    lastSeason >= FIRST_SEASON &&
    lastSeason <= d.season
      ? lastSeason
      : d.season;
  return withValues(
    {
      ...d,
      scope: season === 'career' ? 'career' : 'season',
      season: last,
      system,
      view: view ?? siteView,
    },
    values ?? d.values,
  );
}

/** The parts of the address the preferences decide. */
export const PERSONAL_PARAMS = [
  'scope',
  'season',
  'system',
  'values',
  'min',
  'view',
] as const;

/** `2027` ↔ `26-27`: the address shows both years, as the site does. */
export const seasonParam = (season: number) =>
  `${String(season - 1).slice(-2)}-${String(season).slice(-2)}`;

function parseSeason(text: string | undefined, today: Date): number | null {
  const match = /^(\d{2})-(\d{2})$/.exec(text ?? '');
  if (!match) return null;
  const season = 2000 + Number(match[2]);
  return (Number(match[1]) + 1) % 100 === Number(match[2]) &&
    season >= FIRST_SEASON &&
    season <= seasonOf(today)
    ? season
    : null;
}

/** `{2027, 4}` ↔ `26-27.4`. */
const roundParam = (r: Round) => `${seasonParam(r.season)}.${r.number}`;

function parseRound(text: string | undefined, today: Date): Round | null {
  const [season, week] = (text ?? '').split('.');
  const s = parseSeason(season, today);
  const number = Number(week);
  return s && Number.isInteger(number) && number >= 1 && number <= LAST_WEEK
    ? { season: s, number }
    : null;
}

export const compareRounds = (a: Round, b: Round) =>
  a.season - b.season || a.number - b.number;

export const sameRound = (a: Round | null, b: Round | null) =>
  a?.season === b?.season && a?.number === b?.number;

/** A season keeps only the ends inside it. */
const inScope = (r: Round | null, scope: Scope, season: number) =>
  r && (scope === 'career' || r.season === season) ? r : null;

export function parseQuery(
  params: Readonly<Record<string, string | undefined>>,
  today: Date,
  base: StatsQuery = defaults(today),
): StatsQuery {
  // An address that names its games is a link: the rest of them comes from the site, not from me
  const named = ['scope', 'season', 'from', 'to'].some(key => params[key]);
  const d = named ? defaults(today) : base;
  const season = parseSeason(params['season'], today) ?? d.season;
  // `period` was a mode of its own before the games became a filter: its links open the career
  const scope: Scope =
    params['scope'] === 'career' || params['scope'] === 'period'
      ? 'career'
      : params['scope']
        ? 'season'
        : d.scope;
  let from = inScope(parseRound(params['from'], today), scope, season);
  let to = inScope(parseRound(params['to'], today), scope, season);
  if (from && to && compareRounds(from, to) > 0) [from, to] = [to, from];
  const min = Number(params['min']);
  const sort = /^(-?)([a-z]+)$/i.exec(params['sort'] ?? '');
  return {
    scope,
    season,
    from,
    to,
    system: params['system']
      ? params['system'] === 'positional'
        ? 'Positional'
        : 'Ancient'
      : base.system,
    values: params['values']
      ? params['values'] === 'game'
        ? 'game'
        : 'total'
      : base.values,
    // The minimum belongs to the numbers: named in the address, they come without mine
    min:
      Number.isInteger(min) && min > 0 ? min : params['values'] ? 0 : base.min,
    role: POSITIONS.includes(params['role'] ?? '') ? params['role']! : null,
    active: params['active'] !== '0',
    captains: params['captains'] === '1',
    drafts: params['drafts'] === '1',
    q: params['q']?.trim() ?? '',
    sort: sort ? { key: sort[2], dir: sort[1] ? 'desc' : 'asc' } : null,
    view: params['view']
      ? params['view'] === 'cards'
        ? 'cards'
        : 'table'
      : base.view,
  };
}

/**
 * The query params of the state; `null` for a default, so it leaves the address. What `base`,
 * the person's own defaults, moved is always written: the link says the same to another reader.
 */
export function toParams(
  q: StatsQuery,
  today: Date,
  base: StatsQuery = defaults(today),
): Record<keyof StatsQuery, string | null> {
  const d = defaults(today);
  const plain = (key: 'scope' | 'season' | 'system' | 'values' | 'view') =>
    q[key] === d[key] && base[key] === d[key];
  return {
    scope: plain('scope') ? null : q.scope,
    season:
      q.scope === 'season' && !plain('season') ? seasonParam(q.season) : null,
    from: q.from ? roundParam(q.from) : null,
    to: q.to ? roundParam(q.to) : null,
    system: plain('system') ? null : q.system.toLowerCase(),
    values: plain('values') ? null : q.values,
    min: effectiveMin(q) > 0 ? String(q.min) : null,
    role: q.role,
    active: q.active ? null : '0',
    captains: q.captains ? '1' : null,
    drafts: q.drafts ? '1' : null,
    q: q.q || null,
    sort: q.sort ? `${q.sort.dir === 'desc' ? '-' : ''}${q.sort.key}` : null,
    view: plain('view') ? null : q.view,
  };
}

/** What `GET /stats/players` is asked: the ends of the games, open ends of the career left out. */
export function apiRange(
  q: StatsQuery,
  canDrafts = false,
): { from?: string; to?: string; drafts?: '1' } {
  const text = (r: Round) => `${r.season}-${r.number}`;
  const from =
    q.from ?? (q.scope === 'season' ? { season: q.season, number: 1 } : null);
  const to =
    q.to ??
    (q.scope === 'season' ? { season: q.season, number: LAST_WEEK } : null);
  return {
    ...(from ? { from: text(from) } : {}),
    ...(to ? { to: text(to) } : {}),
    ...(q.drafts && canDrafts ? { drafts: '1' as const } : {}),
  };
}

/** The same request for a season as a key (`2027`) or the career (`all`). */
export const seasonRange = (
  season: SeasonKey,
): { from?: string; to?: string } =>
  season === ALL_TIME
    ? {}
    : { from: `${season}-1`, to: `${season}-${LAST_WEEK}` };

/** Another mode or season counts all its games again. */
export const withScope = (q: StatsQuery, scope: Scope): StatsQuery => ({
  ...q,
  scope,
  from: null,
  to: null,
});

export const withSeason = (q: StatsQuery, season: number): StatsQuery => ({
  ...q,
  season,
  from: null,
  to: null,
});

/**
 * The first game counted. Never an empty range: an end moved past the other drags it along.
 * The first game of the mode is no filter and leaves the address.
 */
export function withFrom(
  q: StatsQuery,
  from: Round,
  options: readonly Round[],
): StatsQuery {
  const to = q.to && compareRounds(from, q.to) > 0 ? from : q.to;
  return {
    ...q,
    from: sameRound(from, options[0] ?? null) ? null : from,
    to: sameRound(to, options.at(-1) ?? null) ? null : to,
  };
}

export function withTo(
  q: StatsQuery,
  to: Round,
  options: readonly Round[],
): StatsQuery {
  const from = q.from && compareRounds(q.from, to) > 0 ? to : q.from;
  return {
    ...q,
    from: sameRound(from, options[0] ?? null) ? null : from,
    to: sameRound(to, options.at(-1) ?? null) ? null : to,
  };
}

/** The threshold of games belongs to per game: totals count everyone (owner 2026-12-22). */
export const effectiveMin = (q: StatsQuery): number =>
  q.values === 'game' ? q.min : 0;

export const withValues = (q: StatsQuery, values: Values): StatsQuery => ({
  ...q,
  values,
  min: values === 'game' && q.min === 0 ? PER_GAME_MIN : q.min,
});

/** The games the pickers offer: those of the season, or every game for the career. */
export const roundOptions = (
  rounds: readonly RoundOption[],
  q: StatsQuery,
): RoundOption[] =>
  q.scope === 'career'
    ? [...rounds]
    : rounds.filter(r => r.season === q.season);

/** Whether the games reach S26/27, the first season of the positional system. */
export function hasPositionalScope(q: StatsQuery): boolean {
  if (q.scope === 'season') return hasPositionalSystem(q.season);
  return q.to ? hasPositionalSystem(q.to.season) : true;
}

export const effectiveSystem = (q: StatsQuery): RatingSystem =>
  hasPositionalScope(q) ? q.system : 'Ancient';

/** The role filter belongs to the positional system: roles count only there (owner 2026-12-22). */
export const hasRoleFilter = (q: StatsQuery): boolean =>
  effectiveSystem(q) === 'Positional';

export const effectiveRole = (q: StatsQuery): string | null =>
  hasRoleFilter(q) ? q.role : null;

/** Seasons of the pickers, the newest first: from S10/11, when the statistics start. */
export const seasonsUntil = (today: Date): number[] =>
  Array.from(
    { length: seasonOf(today) - FIRST_SEASON + 1 },
    (_, i) => seasonOf(today) - i,
  );

/** `2027-5`: the value of a game in the pickers. */
export const roundKey = (r: Round) => `${r.season}-${r.number}`;

/** `Game 5 · 2 January 2027`: a game as the pickers name it, the date in the time zone of the reader. */
export const roundLabel = (r: RoundOption) =>
  [
    LEAGUE_TEXTS().game(r.number),
    dayText(r.date),
    ...(r.draft ? [STATS_TEXTS().draft] : []),
  ].join(' · ');

/** The games of the pickers grouped by season, in the order of the games. */
export function roundGroups(
  options: readonly RoundOption[],
): { season: number; rounds: RoundOption[] }[] {
  const groups = new Map<number, RoundOption[]>();
  for (const r of options)
    groups.set(r.season, [...(groups.get(r.season) ?? []), r]);
  return [...groups].map(([season, rounds]) => ({ season, rounds }));
}

/** A cell of the beach pitch of the wizard as the filter: a code with a side, a role, `None`. */
export function pickToFilter(pick: { role: string; detail: string }): string {
  if (!pick.role) return 'None';
  return positionCode(pick.role, pick.detail || null);
}

/** The filter shown on the beach pitch: the role and the side of the code; nothing for all. */
export function filterToPick(filter: string | null): {
  role: string;
  detail: string;
} {
  if (!filter || filter === 'None') return { role: '', detail: '' };
  const code = POSITION_DETAILS.find(d => d.short === filter);
  return code
    ? { role: code.role, detail: code.code }
    : { role: filter, detail: '' };
}

export interface ActiveFilter {
  key: keyof StatsQuery;
  label: string;
  /** What takes the filter off. */
  off: Partial<StatsQuery>;
}

/**
 * The filters that change the plain table of a season, for the buttons with a cross (S10.189).
 * One that does not act (a role in Ancient, the drafts of a guest) is not named.
 */
export function activeFilters(
  q: StatsQuery,
  canDrafts = false,
): ActiveFilter[] {
  const t = STATS_TEXTS();
  const seasonIn = (r: Round) =>
    q.scope === 'career' ? seasonLabel(r.season) : '';
  const role = effectiveRole(q);
  const min = effectiveMin(q);
  const list: (ActiveFilter | false | null)[] = [
    q.from && {
      key: 'from',
      label: t.off.from(q.from.number, seasonIn(q.from)),
      off: { from: null },
    },
    q.to && {
      key: 'to',
      label: t.off.to(q.to.number, seasonIn(q.to)),
      off: { to: null },
    },
    canDrafts &&
      q.drafts && { key: 'drafts', label: t.drafts, off: { drafts: false } },
    min > 0 && { key: 'min', label: t.off.min(min), off: { min: 0 } },
    !q.active && {
      key: 'active',
      label: t.off.inactive,
      off: { active: true },
    },
    q.captains && {
      key: 'captains',
      label: t.captains,
      off: { captains: false },
    },
    role !== null && {
      key: 'role',
      label:
        role === 'None' ? LEAGUE_TEXTS().positions.none : t.off.position(role),
      off: { role: null },
    },
  ];
  return list.filter(f => !!f);
}
