import { RELEASES_DATA } from '../../environments/releases.generated';

export type ReleaseKind = 'New' | 'Improved' | 'Fixed' | 'Under the hood';
export type ReleaseArea =
  'Statistics' | 'Admin' | 'Players' | 'Community' | 'Design' | 'Access';

export const RELEASE_AREAS: readonly ReleaseArea[] = [
  'Statistics',
  'Admin',
  'Players',
  'Community',
  'Design',
  'Access',
];

/** A story of the backlog; `path` is relative to `docs/backlog`. */
export interface ReleaseStory {
  readonly id: string;
  readonly path: string;
}

export interface ReleaseChange {
  readonly kind: ReleaseKind;
  readonly area?: ReleaseArea;
  readonly text: string;
  readonly stories: readonly ReleaseStory[];
}

export interface ReleaseNote {
  readonly version: string;
  readonly date: string;
  readonly title: string;
  readonly changes: readonly ReleaseChange[];
}

export interface EarlyStage {
  readonly date: string;
  readonly title: string;
  readonly lead: string;
  readonly changes: readonly ReleaseChange[];
}

export interface PlannedItem {
  readonly title: string;
  readonly lead: string;
  readonly status: 'planned' | 'in progress';
}

export interface ReleaseNotes {
  readonly releases: readonly ReleaseNote[];
  readonly early: readonly EarlyStage[];
  readonly next: readonly PlannedItem[];
}

/** Releases (newest first), the early history and the plan, built from docs/releases (ADR 0022). */
export const RELEASE_NOTES = RELEASES_DATA as ReleaseNotes;

/** The site does not serve `docs/`, so a story opens in the public repository. */
export const storyUrl = (story: ReleaseStory): string =>
  `https://github.com/bgrmv/sfl/blob/main/docs/backlog/${story.path}`;

export function filterByArea<
  T extends { readonly changes: readonly ReleaseChange[] },
>(items: readonly T[], area: ReleaseArea | null): T[] {
  if (!area) return [...items];
  return items
    .map(item => ({
      ...item,
      changes: item.changes.filter(c => c.area === area),
    }))
    .filter(item => item.changes.length > 0);
}

/** The changes of one release or stage, parted by who they are for (S10.195). */
export interface ChangeDigest {
  /** What a visitor or a player notices, corrections last; under a filter, the changes of the area. */
  readonly people: readonly ReleaseChange[];
  readonly organisers: readonly ReleaseChange[];
  readonly technical: readonly ReleaseChange[];
  /** Every story once: the numbers wait inside the fold. */
  readonly stories: readonly ReleaseStory[];
}

export type ReleaseDigest = Omit<ReleaseNote, 'changes'> & ChangeDigest;

export interface ReleaseDay {
  readonly date: string;
  readonly news: readonly ReleaseDigest[];
  /** Releases of the day with nothing for a visitor. */
  readonly quiet: readonly ReleaseDigest[];
}

/** A change without an area is for everybody: what only the staff sees is written as `Admin`. */
export function digestOf<
  T extends { readonly changes: readonly ReleaseChange[] },
>(item: T, area: ReleaseArea | null): Omit<T, 'changes'> & ChangeDigest {
  const { changes: all, ...rest } = item;
  const changes = area ? all.filter(c => c.area === area) : all;
  const technical = changes.filter(c => c.kind === 'Under the hood');
  const seen = changes.filter(c => c.kind !== 'Under the hood');
  const isStaff = (c: ReleaseChange) => !area && c.area === 'Admin';
  return {
    ...rest,
    people: [
      ...seen.filter(c => !isStaff(c) && c.kind !== 'Fixed'),
      ...seen.filter(c => !isStaff(c) && c.kind === 'Fixed'),
    ],
    organisers: seen.filter(isStaff),
    technical,
    stories: [
      ...new Map(changes.flatMap(c => c.stories).map(s => [s.id, s])).values(),
    ],
  };
}

/** Releases come newest first; dozens of them may share a day. */
export function digestByDay(
  releases: readonly ReleaseNote[],
  area: ReleaseArea | null,
): ReleaseDay[] {
  const days = new Map<
    string,
    { news: ReleaseDigest[]; quiet: ReleaseDigest[] }
  >();
  for (const release of filterByArea(releases, area)) {
    const digest = digestOf(release, area);
    const day = days.get(release.date) ?? { news: [], quiet: [] };
    (digest.people.length > 0 ? day.news : day.quiet).push(digest);
    days.set(release.date, day);
  }
  return [...days].map(([date, day]) => ({ date, ...day }));
}
