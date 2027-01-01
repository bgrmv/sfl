import { inject, Service } from '@angular/core';
import {
  gameDuelAnswerSchema,
  gameSchema,
  gamesSchema,
  gameHistorySchema,
  fanOptionSchema,
  fanOptionsSchema,
  missingGamesSchema,
  processQueueSchema,
  queueWeeksSchema,
  skippedWeeksSchema,
  storyAuthorOptionsSchema,
  type StoryAuthorOption,
  type FanInput,
  type FanOption,
  type GameAdditions,
  type GameDuel,
  type GameHistoryDTO,
  type GameKind,
  type GameTodoInput,
  type GameTodoPatch,
  type GameTodoReplyInput,
  type MissingGames,
  type ProcessQueue,
  type QueueWeeks,
  type SkippedWeek,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';
import { IGameDTO } from '../model/game';

// The response is checked against the shared schema; the client keeps the dates
// of a game as Date (see IGameDTO), so the checked data is typed accordingly
// The wire has ISO strings, the client works with Date: converted at the boundary
const withDates = (game: unknown): IGameDTO => {
  const wire = game as Record<string, unknown>;
  const date = (value: unknown) =>
    typeof value === 'string' ? new Date(value) : value;
  return {
    ...wire,
    playedAt: date(wire['playedAt']),
    ...(wire['createdAt'] ? { createdAt: date(wire['createdAt']) } : null),
    ...(wire['updatedAt'] ? { updatedAt: date(wire['updatedAt']) } : null),
  } as IGameDTO;
};
const asGame = map(withDates);
const asGames = map((games: unknown) => (games as unknown[]).map(withDates));

/** How many games one portion of the public list brings (S10.102). */
export const GAMES_PORTION = 10;

@Service({ autoProvided: false })
export class GameService {
  private readonly httpService = inject(HttpService);

  public findById(id: string): Observable<IGameDTO> {
    return this.httpService
      .get<unknown>(`games/${id}`)
      .pipe(checkedResponse(gameSchema, 'GET games/:id'), asGame);
  }

  /** The games of the league; the friendly ones come only when `kind` asks for them (S10.227). */
  public find(
    filter: Omit<Partial<IGameDTO>, 'kind'> & { kind?: GameKind | 'all' } = {},
  ): Observable<IGameDTO[]> {
    return this.httpService
      .get<unknown>('games', filter)
      .pipe(checkedResponse(gamesSchema, 'GET games'), asGames);
  }

  /**
   * A portion of the public list of a season, newest first (S10.102): only published games;
   * `drafts` adds the drafts for the staff (S10.30), `kind` the friendly games (S10.228).
   */
  public findPublished(
    season: number,
    offset: number,
    limit = GAMES_PORTION,
    drafts = false,
    kind?: 'all',
    upsets = false,
  ): Observable<IGameDTO[]> {
    return this.httpService
      .get<unknown>('games', {
        season,
        status: 'published',
        order: 'desc',
        limit,
        offset,
        // The drafts too, for the staff: the server ignores it for anyone else (S10.30)
        ...(drafts ? { drafts: '1' } : {}),
        ...(kind ? { kind } : {}),
        ...(upsets ? { upsets: '1' } : {}),
      })
      .pipe(checkedResponse(gamesSchema, 'GET games'), asGames);
  }

  /** The captains of a published game or of a game ahead; `null`: nothing to tell (S10.149). */
  public duel(season: number, number: number): Observable<GameDuel | null> {
    return this.httpService.get<unknown>('games/duel', { season, number }).pipe(
      checkedResponse(gameDuelAnswerSchema, 'GET games/duel'),
      map(answer => answer.duel),
    );
  }

  /** The skipped weeks of a season with the public reason (S10.32). */
  public skipped(season: number): Observable<SkippedWeek[]> {
    return this.httpService
      .get<unknown>('games/skipped', { season })
      .pipe(checkedResponse(skippedWeeksSchema, 'GET games/skipped'));
  }

  /** The past Saturdays that wait for their game, by season (admin). */
  public missing(): Observable<MissingGames> {
    return this.httpService
      .get<unknown>('games/missing')
      .pipe(checkedResponse(missingGamesSchema, 'GET games/missing'));
  }

  /** How much of the old games is processed, by season (S10.40). */
  public queue(): Observable<ProcessQueue> {
    return this.httpService
      .get<unknown>('games/queue')
      .pipe(checkedResponse(processQueueSchema, 'GET games/queue'));
  }

  /** A portion of the queue of old games, the newest week first. */
  public queueWeeks(query: {
    show: string;
    season?: number;
    offset: number;
    limit: number;
  }): Observable<QueueWeeks> {
    return this.httpService
      .get<unknown>('games/queue/weeks', query)
      .pipe(checkedResponse(queueWeeksSchema, 'GET games/queue/weeks'));
  }

  /** Who may sign the story of a game (S10.132): the accounts of the site, id and name. */
  public storyAuthors(): Observable<StoryAuthorOption[]> {
    return this.httpService
      .get<unknown>('users/story-authors')
      .pipe(
        checkedResponse(storyAuthorOptionsSchema, 'GET users/story-authors'),
      );
  }

  /** Who may be chosen as a fan (S10.141): players, signed-in users and fans, with Recent. */
  public fanOptions(): Observable<FanOption[]> {
    return this.httpService
      .get<unknown>('users/fan-options')
      .pipe(checkedResponse(fanOptionsSchema, 'GET users/fan-options'));
  }

  /** Writes a new fan down (S10.141); the same name again is a 409. */
  public createFan(fan: FanInput): Observable<FanOption> {
    return this.httpService
      .post<FanInput, unknown>('users/fans', fan)
      .pipe(checkedResponse(fanOptionSchema, 'POST users/fans'));
  }

  public create(game: IGameDTO) {
    return this.httpService.post<IGameDTO>(`games`, game);
  }

  /** `version` is the one the editor saw: the server refuses a save of an old one (S10.54). */
  public update(
    id: string,
    game: IGameDTO,
    version?: number,
  ): Observable<IGameDTO> {
    return this.httpService.patch<IGameDTO, IGameDTO>(
      `games/${id}`,
      game,
      version === undefined ? {} : { 'If-Match': String(version) },
    );
  }

  /** The story, the fans, the review and the note of a published game (S10.226): no revoke. */
  public updateAdditions(
    id: string,
    additions: GameAdditions,
    version?: number,
  ): Observable<IGameDTO> {
    return this.httpService
      .patch<GameAdditions, unknown>(
        `games/${id}/additions`,
        additions,
        version === undefined ? {} : { 'If-Match': String(version) },
      )
      .pipe(checkedResponse(gameSchema, 'PATCH games/:id/additions'), asGame);
  }

  public replace(id: string, game: IGameDTO) {
    return this.httpService.put<IGameDTO>(`games/${id}`, game);
  }

  /** Takes or renews the lease of the game; 409 says who is editing it (S10.54). */
  public lock(id: string): Observable<IGameDTO> {
    return this.httpService
      .post<unknown, unknown>(`games/${id}/lock`)
      .pipe(checkedResponse(gameSchema, 'POST games/:id/lock'), asGame);
  }

  public unlock(id: string): Observable<null> {
    return this.httpService.delete<null>(`games/${id}/lock`);
  }

  /**
   * The confirmation of the person who asks; the second one of another person publishes (S10.35).
   * `version` is the one he saw: the server refuses a vote for another one (S13.6).
   */
  public confirm(id: string, version?: number): Observable<IGameDTO> {
    return this.httpService
      .post<unknown, unknown>(
        `games/${id}/confirm`,
        undefined,
        version === undefined ? {} : { 'If-Match': String(version) },
      )
      .pipe(checkedResponse(gameSchema, 'POST games/:id/confirm'), asGame);
  }

  public unconfirm(id: string): Observable<IGameDTO> {
    return this.httpService
      .delete<unknown>(`games/${id}/confirm`)
      .pipe(checkedResponse(gameSchema, 'DELETE games/:id/confirm'), asGame);
  }

  public revoke(id: string, reason: string): Observable<IGameDTO> {
    return this.httpService
      .post<{ reason: string }, unknown>(`games/${id}/revoke`, { reason })
      .pipe(checkedResponse(gameSchema, 'POST games/:id/revoke'), asGame);
  }

  /** The versions of the game and what changed since my last vote (S10.158). */
  public history(id: string): Observable<GameHistoryDTO> {
    return this.httpService
      .get<unknown>(`games/${id}/history`)
      .pipe(checkedResponse(gameHistorySchema, 'GET games/:id/history'));
  }

  /** A new open item of the to-do list (S10.99); not a change of the game. */
  public addTodo(id: string, todo: GameTodoInput): Observable<IGameDTO> {
    return this.httpService
      .post<GameTodoInput, unknown>(`games/${id}/todos`, todo)
      .pipe(checkedResponse(gameSchema, 'POST games/:id/todos'), asGame);
  }

  /** A reply under an open item (S10.157). */
  public replyTodo(
    id: string,
    todoId: string,
    reply: GameTodoReplyInput,
  ): Observable<IGameDTO> {
    return this.httpService
      .post<GameTodoReplyInput, unknown>(
        `games/${id}/todos/${todoId}/replies`,
        reply,
      )
      .pipe(
        checkedResponse(gameSchema, 'POST games/:id/todos/:todoId/replies'),
        asGame,
      );
  }

  /** Its author closes the item or opens it again, the admin does it with a reason (S10.157). */
  public patchTodo(
    id: string,
    todoId: string,
    patch: GameTodoPatch,
  ): Observable<IGameDTO> {
    return this.httpService
      .patch<GameTodoPatch, unknown>(`games/${id}/todos/${todoId}`, patch)
      .pipe(
        checkedResponse(gameSchema, 'PATCH games/:id/todos/:todoId'),
        asGame,
      );
  }
}
