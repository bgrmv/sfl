import { Injectable, signal } from '@angular/core';
import { format, parseISO } from 'date-fns';
import { LATEST_RELEASE } from '../../environments/latest-release.generated';

/**
 * What every page needs of the releases: the line of the footer and the dot of the menu. The
 * notes themselves (`release-notes.ts`) load only with their page.
 */
export interface LatestRelease {
  readonly version: string;
  readonly date: string;
}

export const LATEST = LATEST_RELEASE as LatestRelease | null;

/** "2026-11-18" -> "18 Nov 2026" */
export const releaseDate = (date: string): string =>
  format(parseISO(date), 'd MMM yyyy');

/** "Release 1.0.0 · 18 Nov 2026": the footer line; the date comes from the notes of that release. */
export function releaseLine(
  version: string,
  latest: LatestRelease | null,
): string {
  const head = `Release ${version}`;
  return latest?.version === version
    ? `${head} · ${releaseDate(latest.date)}`
    : head;
}

export function hasUnseenRelease(
  latest: string | undefined,
  seen: string | null,
): boolean {
  return latest !== undefined && latest !== seen;
}

const SEEN_KEY = 'sfl.releases.seen';

/** The “new” dot of the menu: shown until the page of the last release was opened. */
@Injectable({ providedIn: 'root' })
export class ReleaseSeenService {
  private readonly latest = LATEST?.version;
  readonly unseen = signal(hasUnseenRelease(this.latest, read()));

  markSeen(): void {
    if (this.latest) write(this.latest);
    this.unseen.set(false);
  }
}

function read(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}

function write(version: string): void {
  try {
    localStorage.setItem(SEEN_KEY, version);
  } catch {
    // storage is blocked: the dot comes back on the next visit, nothing breaks
  }
}
