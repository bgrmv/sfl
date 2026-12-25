import { Injectable } from '@nestjs/common';

/** A write past the API (a script, mongosh) shows after this time at the latest. */
export const PUBLISHED_GAMES_TTL_MS = 5 * 60 * 1000;

/**
 * What is calculated from the published games, kept in the memory of the process
 * (S13.8). One value for everybody: those who come while it is read wait for the
 * same read. Whoever changes the games calls `clear()` after the commit; a read
 * that began before it answers its own callers and is not kept.
 */
@Injectable()
export class PublishedGamesCache {
  private kept: { at: number; value: Promise<unknown> } | null = null;

  get<T>(load: () => Promise<T>): Promise<T> {
    if (this.kept && Date.now() - this.kept.at < PUBLISHED_GAMES_TTL_MS) {
      return this.kept.value as Promise<T>;
    }
    const entry = { at: Date.now(), value: load() };
    this.kept = entry;
    // A failure is not kept: the next one tries again
    entry.value.catch(() => {
      if (this.kept === entry) this.kept = null;
    });
    return entry.value;
  }

  clear(): void {
    this.kept = null;
  }
}
