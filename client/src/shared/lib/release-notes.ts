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
