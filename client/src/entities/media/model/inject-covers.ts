import { inject, type Signal, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { type GameCover, MEDIA_COVERS_MAX } from '@sfl/schemas';
import { catchError, EMPTY, mergeMap } from 'rxjs';
import { MediaService } from '../api/media.service';

export type GameCovers = ReadonlyMap<string, GameCover>;

/**
 * The previews of the games on the page by the id of the game (S15.21). A game is asked for once,
 * so the next portion of a list asks only for its own; the page waits for nothing and lives
 * without them. No ids, no request: that is how a flag turns it off.
 */
export function injectCovers(
  gameIds: Signal<readonly string[]>,
  /** The staff look at the drafts too (S15.30). */
  drafts: Signal<boolean> = signal(false),
): Signal<GameCovers> {
  const media = inject(MediaService);
  const covers = signal<GameCovers>(new Map());
  const asked = new Set<string>();

  toObservable(gameIds)
    .pipe(
      mergeMap(ids => {
        const fresh = [...new Set(ids)]
          .filter(id => id && !asked.has(id))
          .slice(0, MEDIA_COVERS_MAX);
        if (!fresh.length) return EMPTY;
        fresh.forEach(id => asked.add(id));
        return media.covers(fresh, drafts()).pipe(catchError(() => EMPTY));
      }),
      takeUntilDestroyed(),
    )
    .subscribe(list =>
      covers.update(
        known => new Map([...known, ...list.map(c => [c.gameId, c] as const)]),
      ),
    );
  return covers.asReadonly();
}
