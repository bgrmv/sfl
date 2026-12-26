import { inject, Injectable } from '@angular/core';
import {
  catchError,
  concatMap,
  map,
  of,
  switchMap,
  throwError,
  type Observable,
} from 'rxjs';
import { saturdaysOfSeason } from '@sfl/domain';
import { EnumGameStatus, GameService, type IGameDTO } from '@entities/game';
import { TeamsService } from '@entities/team';

export interface Week {
  season: number;
  number: number;
}

/** The Saturday of a week, `2015-11-14`; null when the season has no such week. */
export function saturdayOf({ season, number }: Week): string | null {
  return (
    saturdaysOfSeason(season)[number - 1]?.toISOString().slice(0, 10) ?? null
  );
}

/** A week whose game somebody already fills: the queue does not write over it. */
export class WeekTakenError extends Error {}

/**
 * Writes the week of an old game (S10.40): its note or "there was no game". The note is the
 * private note of the staff of a new game without statistics, so the wizard goes on from it.
 */
@Injectable()
export class ProcessNotes {
  private readonly games = inject(GameService);
  private readonly teams = inject(TeamsService);

  find(week: Week): Observable<IGameDTO | null> {
    return this.games
      .find({ season: week.season, number: week.number })
      .pipe(map(games => games[0] ?? null));
  }

  saveNote(week: Week, staffNote: string, seen?: number) {
    return this.write(week, { staffNote }, seen);
  }

  /** `skipReason` is public (S10.32). */
  skip(week: Week, skipReason = '') {
    return this.write(week, { status: EnumGameStatus.Skipped, skipReason });
  }

  /** A skipped week waits for its game again; the server drops the reason (S10.32). */
  restore(week: Week): Observable<IGameDTO> {
    return this.find(week).pipe(
      switchMap(game =>
        game?.status === EnumGameStatus.Skipped
          ? this.update(game, { status: EnumGameStatus.New, skipReason: '' })
          : throwError(() => new WeekTakenError('This week is not skipped')),
      ),
    );
  }

  /** `seen`: the version the person looked at; the server refuses a save of an old one. */
  private write(
    week: Week,
    change: Partial<IGameDTO>,
    seen?: number,
  ): Observable<IGameDTO> {
    return this.find(week).pipe(
      switchMap(game => {
        if (!game) return this.create(week, change);
        if (game.status !== EnumGameStatus.New || game.statistics.length)
          return throwError(
            () => new WeekTakenError('This game is already being filled'),
          );
        return this.update(game, change, seen);
      }),
    );
  }

  private create(week: Week, change: Partial<IGameDTO>) {
    return this.teams.find().pipe(
      switchMap(teams =>
        this.games.create({
          ...week,
          // Noon: the same calendar day in Riga and in UTC
          playedAt: new Date(`${saturdayOf(week)}T12:00:00Z`),
          status: EnumGameStatus.New,
          teams,
          statistics: [],
          kornatovskyLink: '',
          kornatovskyNote: '',
          description: '',
          ...change,
        } as unknown as IGameDTO),
      ),
    );
  }

  private update(game: IGameDTO, change: Partial<IGameDTO>, seen?: number) {
    const id = game.id!;
    const free = () => this.games.unlock(id).pipe(catchError(() => of(null)));
    return this.games.lock(id).pipe(
      switchMap(() =>
        this.games.update(id, { ...game, ...change }, seen ?? game.version),
      ),
      concatMap(saved => free().pipe(map(() => saved))),
      catchError(error =>
        free().pipe(switchMap(() => throwError(() => error as unknown))),
      ),
    );
  }
}
