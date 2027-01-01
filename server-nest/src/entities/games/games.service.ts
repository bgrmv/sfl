import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  PreconditionFailedException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  captainsDuel,
  GameMetadataError,
  afterEdit,
  afterUnconfirm,
  changesSince,
  closeVersion,
  confirmationRefusal,
  countMissing,
  countsInLeague,
  creatorAfterSave,
  gameAuthor,
  friendlyNumber,
  gameWeek,
  isFriendly,
  latestVotes,
  onlyAdditionsChanged,
  matchesSeasonCalendar,
  missingGames,
  openTodos,
  processQueue,
  queueSummary,
  queueWeeks,
  type QueueGame,
  type QueueShow,
  recordVersion,
  returnedAfterEdit,
  todoClosing,
  savedGameStatus,
  scoreMismatches,
  seasonLabel,
  seasonOf,
  statusAfterConfirmation,
  upcomingForecast,
  UPSET_MAX_EXPECTED,
  type RangeGameInput,
  versionSteps,
  type GameNews,
  type GameVersion,
  type VersionVote,
} from '@sfl/domain';
import { randomUUID } from 'node:crypto';
import {
  gameRuleViolations,
  GAME_RULE_MESSAGES,
  hasPositions,
  type GameAdditions,
  type GameKind,
  type GameDuel,
  type GameHistoryDTO,
  type GameTodoInput,
  GAME_TODO_REPLIES_MAX,
  type GameTodoPatch,
  type GameTodoReplyInput,
  type SkippedWeek,
} from '@sfl/schemas';
import mongoose, { ClientSession, Connection, Model, Types } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service';
import { SeasonLockService } from '../seasons/season-lock.service';
import { assertStoryAuthor, storyAuthorNames } from '../users/story-authors';
import { assertFans, namedFans, peopleOf } from '../users/fans';
import { assertInvited, namedInvited } from '../users/invited';
import { IUser, User } from '../users/users.schema';
import { FileLoggerService } from 'src/shared/services/logger.service';
import {
  ForecastService,
  GameSnapshot,
  PlayerMetadataService,
  PublishedGamesCache,
  TransactionService,
} from '../statistics';
import {
  EnumGameStatus,
  Game,
  IGame,
  IGameMetadata,
  IPlayerGameResultMetadata,
} from './game.schema';
import { LEAGUE_GAMES } from './league-games';
import { contentOf, recordOf, versionOf } from './game-history';
import { refusal } from 'src/shared/utils/refusal';

/** The lease of a game lasts this long and is renewed by the pulse of the editor (ADR 0015). */
export const LOCK_TTL_MS = 2 * 60 * 1000;

/** A list without a season is capped: a game weighs about 18 KB. */
export const DEFAULT_GAMES_LIMIT = 100;
export const MAX_GAMES_LIMIT = 500;

/** So much of a note is shown in the queue of old games (S10.40). */
const NOTE_START = 160;

const NUMBER_TAKEN = 'A game with this number and season already exists';

/** A to-do list longer than this is a mistake, not a check (S10.99). */
export const MAX_TODOS = 100;

/** Who saves a game: the account and the version he saw (`If-Match`). */
export interface Editor {
  accountId: string;
  ifMatch?: string;
}

/** A game as read from the database, for its history (S10.158). */
type StoredGame = IGame & { _id: Types.ObjectId; updatedAt?: Date };
type GameDay = Pick<IGame, 'kind' | 'playedAt' | 'season' | 'number'>;

const omitUndefined = <T extends object>(value: T) =>
  Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as Partial<T>;

/** The reason goes with the status: a week that is not skipped any more has none (S10.32). */
const skipReasonOf = (game: Pick<IGame, 'status' | 'skipReason'>) =>
  game.status === EnumGameStatus.Skipped ? (game.skipReason ?? '') : '';

const toSnapshot = (
  game: {
    id?: string;
    _id?: unknown;
    kind?: IGame['kind'];
    season: number;
    status: IGame['status'];
    metadata?: IGameMetadata;
  } | null,
): GameSnapshot | null =>
  game
    ? {
        id: String(game._id ?? game.id),
        kind: game.kind,
        season: game.season,
        status: game.status,
        metadata: game.metadata,
      }
    : null;

@Injectable()
export class GamesService {
  constructor(
    @InjectModel(Game.name)
    private readonly gameModel: Model<IGame>,

    @InjectModel(User.name)
    private readonly userModel: Model<IUser>,

    private readonly playerMetadata: PlayerMetadataService,

    private readonly transactions: TransactionService,
    private readonly publishedGames: PublishedGamesCache,

    private readonly forecasts: ForecastService,

    private readonly notifications: NotificationsService,
    private readonly seasonLock: SeasonLockService,

    private readonly logger: FileLoggerService,

    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  /**
   * The name of the author of each story (S10.132), made from the profile for the answer:
   * one read of the users for the whole list.
   */
  async withStoryAuthors(games: object[]) {
    const idOf = (g: object) =>
      (g as { storyAuthorId?: string | null }).storyAuthorId ?? '';
    const fansOf = (g: object) =>
      (g as { fanIds?: string[] | null }).fanIds ?? null;
    const invitedOf = (g: object) =>
      (g as Pick<IGame, 'invited'>).invited ?? [];
    // The fans and the invited players are named here too (S10.141, S10.229)
    const [authors, people] = await Promise.all([
      storyAuthorNames(this.connection, games.map(idOf).filter(Boolean)),
      peopleOf(
        this.connection,
        games.flatMap(g => [
          ...(fansOf(g) ?? []),
          ...invitedOf(g).map(i => i.userId),
        ]),
      ),
    ]);
    return games.map(g => ({
      ...g,
      storyAuthor: authors.get(idOf(g))?.name ?? '',
      ...(authors.get(idOf(g))?.deceased
        ? { storyAuthorDeceased: true }
        : null),
      ...(authors.get(idOf(g))?.playerId
        ? { storyAuthorPlayerId: authors.get(idOf(g))!.playerId }
        : null),
      // A fan belongs to a game: the author is marked when he is a fan of this one
      storyAuthorFan: !!idOf(g) && !!fansOf(g)?.includes(idOf(g)),
      ...(fansOf(g) ? { fans: namedFans(fansOf(g)!, people) } : null),
      ...(invitedOf(g).length
        ? { invited: namedInvited(invitedOf(g), people) }
        : null),
    }));
  }

  async findById(_id: string) {
    this.logger.info('Find game by id', { _id });
    return await this.gameModel.findOne({ _id, deletedAt: null }).exec();
  }

  /**
   * Without a season the list is the newest first and capped (a game weighs
   * about 18 KB, the league has about 2 400 of them): `DEFAULT_GAMES_LIMIT`
   * unless the caller asks for less or more, up to `MAX_GAMES_LIMIT`. The friendly games
   * (S10.227) come only when asked for: whoever counts the list counts the league.
   */
  async find(
    game: Partial<IGame>,
    {
      limit,
      offset,
      order,
      kind = 'league',
      upsets = false,
    }: {
      limit?: number;
      offset?: number;
      order?: 'asc' | 'desc';
      kind?: GameKind | 'all';
      /** Only the unexpected wins, by the sparse index of the winner's percent (S10.238). */
      upsets?: boolean;
    } = {},
  ) {
    this.logger.info('Find games with', {
      ...game,
      limit,
      offset,
      order,
      kind,
      upsets,
    });
    const cap = limit ?? (game.season ? undefined : DEFAULT_GAMES_LIMIT);
    // A season reads in the order of its Saturdays, the whole list newest first;
    // `order` turns it (the public list scrolls newest first, S10.102)
    const dir = (order ?? (game.season ? 'asc' : 'desc')) === 'asc' ? 1 : -1;
    const query = this.gameModel
      .find({
        ...game,
        ...(kind === 'league'
          ? LEAGUE_GAMES
          : kind === 'all'
            ? null
            : { kind }),
        ...(upsets
          ? {
              'metadata.forecast.winnerExpected': { $lte: UPSET_MAX_EXPECTED },
            }
          : null),
        deletedAt: null,
      })
      .sort(
        // The number of a friendly game is no week: it stands between the Saturdays by its day
        kind !== 'league'
          ? { playedAt: dir, number: dir }
          : game.season
            ? { number: dir }
            : { season: dir, number: dir },
      )
      .skip(offset ?? 0);
    return await (cap ? query.limit(cap) : query).exec();
  }

  /**
   * The captains of a game face to face by the published games before it (S10.149): a published
   * game, or one still ahead (its day has not passed), of which only the captains and the
   * forecast are told. `null` for everything else, so a draft stays unknown to the public.
   */
  async duel(
    season: number,
    number: number,
    today = new Date(),
  ): Promise<GameDuel | null> {
    const game = await this.gameModel
      .findOne(
        { ...LEAGUE_GAMES, season, number, deletedAt: null },
        {
          season: 1,
          number: 1,
          playedAt: 1,
          status: 1,
          teams: 1,
          statistics: 1,
        },
      )
      .lean()
      .exec();
    if (!game) return null;
    const published = game.status === EnumGameStatus.Published;
    const startOfToday = new Date(today).setUTCHours(0, 0, 0, 0);
    if (
      !published &&
      (game.status === EnumGameStatus.Skipped ||
        new Date(game.playedAt).getTime() < startOfToday)
    ) {
      return null;
    }

    const squads = game.teams.map(team =>
      game.statistics.filter(s => String(s.teamId) === String(team.id)),
    );
    const captains = squads.map(rows => rows.find(s => s.isCaptain)?.playerId);
    if (squads.length !== 2 || !captains[0] || !captains[1]) return null;
    const ids: [string, string] = [String(captains[0]), String(captains[1])];

    const [before, forms] = await Promise.all([
      this.gameModel
        .find(
          {
            ...LEAGUE_GAMES,
            status: EnumGameStatus.Published,
            deletedAt: null,
            'statistics.playerId': { $in: ids },
            $or: [
              { season: { $lt: season } },
              { season, number: { $lt: number } },
            ],
          },
          {
            season: 1,
            number: 1,
            'metadata.scoreFirstDraft': 1,
            'metadata.scoreSecondDraft': 1,
            [`metadata.players.${ids[0]}`]: 1,
            [`metadata.players.${ids[1]}`]: 1,
          },
        )
        .lean()
        .exec(),
      // A captain alone is not a squad: the forecast waits for the players of both teams
      !published && squads.every(rows => rows.length > 1)
        ? this.forecasts.formsBefore(game)
        : null,
    ]);
    const games = before.map(g => ({
      id: String(g._id),
      season: g.season,
      number: g.number,
      metadata: (g.metadata ?? {}) as RangeGameInput['metadata'],
    }));

    return {
      season,
      number,
      playedAt: new Date(game.playedAt).toISOString(),
      upcoming: !published,
      captains: [
        { playerId: ids[0], color: game.teams[0].color },
        { playerId: ids[1], color: game.teams[1].color },
      ],
      ancient: captainsDuel(games, ids, 'ancient'),
      ...(hasPositions(season)
        ? { positional: captainsDuel(games, ids, 'positional') }
        : {}),
      ...(forms ? { expected: upcomingForecast(game, forms) } : {}),
    };
  }

  /** The skipped weeks of a season (S10.32): only what everybody may read. */
  async skipped(season: number): Promise<SkippedWeek[]> {
    const weeks = await this.gameModel
      .find(
        { season, status: EnumGameStatus.Skipped, deletedAt: null },
        { season: 1, number: 1, skipReason: 1, _id: 0 },
      )
      .sort({ number: 1 })
      .lean()
      .exec();
    return weeks.map(w => ({
      season: w.season,
      number: w.number,
      reason: w.skipReason ?? '',
    }));
  }

  /** Past Saturdays that wait for their game, season by season (`@sfl/domain`). */
  async missing(today = new Date()) {
    const saved = await this.gameModel
      .find(
        { ...LEAGUE_GAMES, deletedAt: null },
        { season: 1, number: 1, _id: 0 },
      )
      .lean()
      .exec();
    const seasons = missingGames(saved, today);
    return { total: countMissing(seasons), seasons };
  }

  /**
   * The past Saturdays on the way to the statistics (S10.40): one light read, the notes cut by the
   * database. A pasted round review is a source as good as the note of the staff.
   */
  private async queue(today: Date) {
    const start = (field: string) => ({
      $trim: {
        input: { $substrCP: [{ $ifNull: [field, ''] }, 0, NOTE_START * 2] },
      },
    });
    const games = await this.gameModel
      .aggregate<Omit<QueueGame, 'id'> & { _id: Types.ObjectId }>([
        { $match: { ...LEAGUE_GAMES, deletedAt: null } },
        {
          $project: {
            season: 1,
            number: 1,
            status: 1,
            staff: start('$staffNote'),
            review: start('$kornatovskyNote'),
          },
        },
        {
          $project: {
            season: 1,
            number: 1,
            status: 1,
            note: { $cond: [{ $ne: ['$staff', ''] }, '$staff', '$review'] },
          },
        },
      ])
      .exec();
    return processQueue(
      games.map(g => ({
        id: String(g._id),
        season: g.season,
        number: g.number,
        status: g.status,
        note: g.note.replace(/\s+/g, ' ').slice(0, NOTE_START),
      })),
      today,
    );
  }

  async queueSummary(today = new Date()) {
    return queueSummary(await this.queue(today));
  }

  async queueWeeks(
    {
      show,
      season,
      offset,
      limit,
    }: { show: QueueShow; season?: number; offset: number; limit: number },
    today = new Date(),
  ) {
    const weeks = queueWeeks(await this.queue(today), show, season);
    return { total: weeks.length, weeks: weeks.slice(offset, offset + limit) };
  }

  /** The status `published` comes only from the confirmations (S10.35). */
  private assertNotPublished(game: { status?: string }) {
    if (game.status === EnumGameStatus.Published) {
      throw new BadRequestException(
        'A game is published by two confirmations, not by saving it',
      );
    }
  }

  /**
   * The season and the number follow from the date (S10.82). A game saved before the rule is
   * edited as it is, until its date, season or number changes.
   */
  private assertCalendar(game: GameDay, stored?: GameDay) {
    if (
      stored &&
      stored.season === game.season &&
      stored.number === game.number &&
      stored.playedAt?.getTime() === game.playedAt.getTime()
    ) {
      return;
    }
    const verdict = matchesSeasonCalendar(game);
    if (verdict.ok === false) {
      throw new BadRequestException(
        verdict.reason === 'not-saturday'
          ? 'A game is played on a Saturday'
          : verdict.reason === 'saturday'
            ? 'A Saturday belongs to the league: a friendly game is played on another day'
            : isFriendly(game)
              ? `A friendly game of this day has the season ${seasonOf(game.playedAt)} and the number ${friendlyNumber(game.playedAt)}`
              : `This Saturday is game ${gameWeek(game.playedAt)} of ${seasonLabel(seasonOf(game.playedAt))}`,
      );
    }
  }

  /** The kind is chosen when the game is created (S10.227): a change would move the ratings. */
  private assertKind(game: Pick<IGame, 'kind'>, stored: Pick<IGame, 'kind'>) {
    if (isFriendly(game) !== isFriendly(stored)) {
      throw new BadRequestException(
        'The kind of a game does not change: the league counts one and not the other',
      );
    }
  }

  /** A closed season keeps its results; a friendly game is no part of them (S10.227). */
  private async assertSeasonOpen(
    game: Pick<IGame, 'kind' | 'season'>,
    session?: ClientSession,
  ) {
    if (!isFriendly(game)) {
      await this.seasonLock.assertOpen(game.season, session);
    }
  }

  /** Published games are not edited, but for a friendly one: nothing counts it (S10.227). */
  private closedForEdit(game: Pick<IGame, 'kind' | 'status'>) {
    return game.status === EnumGameStatus.Published && !isFriendly(game);
  }

  /**
   * The status of a save. A published friendly game stays published, so it is checked as one, on
   * the day of its address.
   */
  private statusAfterSave(
    next: IGame,
    stored: IGame,
    statistics: number,
  ): EnumGameStatus {
    if (stored.status !== EnumGameStatus.Published) {
      return savedGameStatus(
        next.status ?? stored.status,
        statistics,
        stored.status,
      );
    }
    if (next.number !== undefined && next.number !== stored.number) {
      throw new BadRequestException('A published game keeps its day');
    }
    this.assertPublishable({
      ...(stored as Game).toJSON(),
      ...omitUndefined(next),
    });
    return EnumGameStatus.Published;
  }

  /** The stored votes as the rule reads them, with the status the saving gives the game. */
  private storedVotes(
    stored: Pick<IGame, 'kind' | 'createdBy' | 'editors' | 'confirmations'>,
    status: EnumGameStatus | undefined,
  ) {
    return {
      kind: stored.kind,
      status,
      createdBy: stored.createdBy,
      editors: stored.editors,
      confirmations: (stored.confirmations ?? []).map(c => ({
        accountId: c.accountId,
        name: c.name,
        at: c.at,
      })),
    };
  }

  /** New without statistics, a draft with them (GLOSSARY): the wizard saves a game as new. */
  private withStatus(game: IGame): IGame {
    return {
      ...game,
      status: savedGameStatus(game.status, game.statistics?.length ?? 0),
    };
  }

  async create(game: IGame, accountId: string) {
    // Never the body: it has the note of the staff and the ids of accounts (S13.7)
    this.logger.info('Create game', {
      season: game.season,
      number: game.number,
    });
    this.assertNotPublished(game);
    this.assertCalendar(game);
    await assertStoryAuthor(this.connection, game.storyAuthorId);
    await assertFans(this.connection, game.fanIds, game.statistics ?? []);
    await assertInvited(this.connection, game);
    // A new game is not on review: the creator sends it there with his confirmation
    game = {
      ...this.withStatus(game),
      skipReason: skipReasonOf(game),
      editors: [accountId],
      createdBy: accountId,
    };
    if (
      await this.gameModel.findOne({
        number: game.number,
        season: game.season,
        deletedAt: null,
      })
    ) {
      throw new ConflictException(NUMBER_TAKEN);
    }

    try {
      // The game and the metadata of its players are saved together (S3.5)
      return await this.changeGames(async session => {
        await this.assertSeasonOpen(game, session);
        await this.gameModel.create([game], { session });
        const createdGame = await this.gameModel
          .findOne({
            number: game.number,
            season: game.season,
            deletedAt: null,
          })
          .session(session)
          .exec();

        if (!createdGame) {
          throw new InternalServerErrorException('Created game is not found');
        }

        return await this.runMetadataFlow(
          createdGame.toJSON({
            flattenObjectIds: false,
          }) as unknown as WithId<IGame>,
          session,
          null,
          this.historyAfterSave(null, createdGame, accountId).set,
        );
      });
    } catch (error) {
      this.logger.error('Failed to create game', {
        season: game.season,
        number: game.number,
        error,
      });
      if (error instanceof HttpException) {
        throw error;
      }
      // The same number was saved between the check above and the write (S13.15)
      if ((error as { code?: number })?.code === 11000) {
        throw new ConflictException(NUMBER_TAKEN);
      }
      throw new InternalServerErrorException('Unexpected error occurred');
    }
  }

  /**
   * A game is changed by the holder of its lease, in the version he saw, and
   * only while it is not published (S10.54, S10.35), a friendly game always (S10.227). Returns
   * the stored game. Read in the transaction of the write (S13.15): of two saves at once the second
   * conflicts, runs again and sees the version of the first.
   */
  private async assertEditable(
    _id: string,
    game: Pick<IGame, 'kind' | 'season' | 'status'>,
    editor: Editor,
    session: ClientSession,
  ) {
    const stored = await this.gameModel
      .findOne({ _id, deletedAt: null })
      .session(session)
      .exec();
    if (!stored) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    this.assertKind(game, stored);
    if (stored.status !== EnumGameStatus.Published || !isFriendly(stored)) {
      this.assertNotPublished(game);
    }
    // Neither a change of a closed season nor a move into one (S10.140)
    for (const season of new Set([stored.season, game.season ?? stored.season]))
      await this.assertSeasonOpen({ kind: stored.kind, season }, session);
    if (this.closedForEdit(stored)) {
      throw new ConflictException(
        'Revoke the published game before changing it',
      );
    }

    const lock = stored.lock;
    const held =
      lock &&
      lock.accountId === editor.accountId &&
      lock.expiresAt > new Date();
    if (!held) {
      throw new ConflictException('Take the game before you change it');
    }
    this.assertSeen(stored, editor.ifMatch);
    return stored;
  }

  /**
   * The write takes only the game that was checked (S8.31): not published, in the version
   * the check read. Holds even if the check is ever moved out of the transaction.
   */
  private checkedGame(
    _id: string,
    stored: Pick<IGame, 'kind' | 'version' | 'status'>,
  ) {
    const version = stored.version ?? 1;
    return {
      _id,
      deletedAt: null,
      status: isFriendly(stored)
        ? stored.status
        : { $ne: EnumGameStatus.Published },
      // A game saved before the versions has none and is read as the first
      version: version === 1 ? { $in: [1, null] } : version,
    };
  }

  private changedMeanwhile() {
    return new ConflictException(
      'The game was changed or published while you were saving it',
    );
  }

  /** 412 when the person acts on another version than the one he saw (`If-Match`). */
  private assertSeen(stored: { version?: number }, ifMatch?: string) {
    if (ifMatch !== undefined && Number(ifMatch) !== (stored.version ?? 1)) {
      throw new PreconditionFailedException(
        'The game was changed since you opened it',
      );
    }
  }

  /**
   * Takes the lease or renews it: one atomic update that succeeds only when the
   * game is free, expired or already his (ADR 0015).
   */
  async lock(_id: string, accountId: string) {
    const now = new Date();
    const name = await this.nameOf(accountId);
    const asked = await this.gameModel
      .findOne({ _id, deletedAt: null })
      .select('season kind')
      .lean()
      .exec();
    if (asked) await this.assertSeasonOpen(asked);

    const taken = await this.gameModel
      .findOneAndUpdate(
        {
          _id,
          deletedAt: null,
          // The kind of a game does not change, so it is as it was read
          ...(isFriendly(asked)
            ? null
            : { status: { $ne: EnumGameStatus.Published } }),
          $or: [
            { lock: null },
            { lock: { $exists: false } },
            { 'lock.expiresAt': { $lt: now } },
            { 'lock.accountId': accountId },
          ],
        },
        {
          $set: {
            lock: {
              accountId,
              name,
              acquiredAt: now,
              expiresAt: new Date(now.getTime() + LOCK_TTL_MS),
            },
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (taken) return taken;

    const stored = await this.gameModel
      .findOne({ _id, deletedAt: null })
      .exec();
    if (!stored) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    if (this.closedForEdit(stored)) {
      throw new ConflictException(
        'Revoke the published game before changing it',
      );
    }
    throw new ConflictException(
      `${stored.lock?.name ?? 'Someone'} is editing this game until ${stored.lock?.expiresAt.toISOString()}`,
    );
  }

  /** The name a person is shown by: the name, else the email. */
  private async nameOf(accountId: string) {
    const user = await this.userModel
      .findById(new mongoose.Types.UUID(accountId))
      .select('name email')
      .lean()
      .exec();
    return user?.name || user?.email || 'Someone';
  }

  /** Only the holder releases; the lease of another stays. */
  async unlock(_id: string, accountId: string) {
    await this.gameModel
      .updateOne({ _id, 'lock.accountId': accountId }, { $set: { lock: null } })
      .exec();
    return null;
  }

  async update(_id: string, input: IGame, editor: Editor) {
    this.logger.info('Update game', { _id });
    try {
      return await this.changeGames(async session => {
        const stored = await this.assertEditable(_id, input, editor, session);
        this.assertCalendar(input, stored);
        // A patch without statistics keeps the stored ones, and they decide the status
        const statistics = input.statistics ?? stored.statistics ?? [];
        await assertStoryAuthor(
          this.connection,
          input.storyAuthorId,
          stored.storyAuthorId,
        );
        await assertFans(
          this.connection,
          input.fanIds,
          statistics,
          stored.fanIds,
        );
        await assertInvited(
          this.connection,
          {
            kind: stored.kind,
            invited: input.invited ?? stored.invited,
            fanIds: input.fanIds ?? stored.fanIds,
            statistics,
          },
          stored.invited,
        );
        const status = this.statusAfterSave(input, stored, statistics.length);

        const creator = creatorAfterSave(
          { statistics: stored.statistics?.length ?? 0 },
          statistics.length,
          editor.accountId,
        );

        const kept = await this.readHistory(stored, session);
        const onlyAdditions = this.onlyAdditions(stored, {
          ...stored.toJSON(),
          ...omitUndefined(input),
          status,
        });
        const before = await this.gameModel
          // A change of the content takes the votes of the others back and raises the version
          .findOneAndUpdate(this.checkedGame(_id, stored), {
            $set: {
              ...input,
              skipReason: skipReasonOf({ ...input, status }),
              ...(creator ? { createdBy: creator } : {}),
              ...afterEdit(
                this.storedVotes(stored, status),
                editor.accountId,
                onlyAdditions,
              ),
            },
            $addToSet: { editors: editor.accountId },
            $inc: { version: 1 },
          })
          .session(session)
          .exec();

        if (!before) throw this.changedMeanwhile();

        const updated = await this.gameModel
          .findOne({ _id, deletedAt: null })
          .session(session)
          .exec();

        const history = this.historyAfterSave(
          kept,
          updated,
          editor.accountId,
          onlyAdditions,
        );
        await this.tellSaved(stored, updated, editor, history.sitting, session);

        return await this.runMetadataFlow(
          updated.toJSON({
            flattenObjectIds: false,
          }) as unknown as WithId<IGame>,
          session,
          toSnapshot(before),
          history.set,
        );
      });
    } catch (error) {
      this.logger.error('Failed to update game', { _id, error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException('Unexpected error occurred');
    }
  }

  /** Whether the save leaves everything the votes are for as it is (S10.226). */
  private onlyAdditions(stored: IGame, next: object) {
    return onlyAdditionsChanged(contentOf(stored), contentOf(next as IGame));
  }

  /**
   * The additions of a published game (S10.226): the story, the fans, the review, the note. They
   * count for nothing, so the publication, the votes and the statistics stay; the history keeps
   * who changed them. A published game has no lease, so the version stops two people at once.
   */
  async updateAdditions(_id: string, input: GameAdditions, editor: Editor) {
    return await this.changeGames(async session => {
      const stored = await this.gameModel
        .findOne({ _id, deletedAt: null })
        .session(session)
        .exec();
      if (!stored) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      await this.assertSeasonOpen(stored, session);
      if (stored.status !== EnumGameStatus.Published) {
        throw new ConflictException(
          'The game is not published: change it in the wizard',
        );
      }
      this.assertSeen(stored, editor.ifMatch);
      await assertStoryAuthor(
        this.connection,
        input.storyAuthorId,
        stored.storyAuthorId,
      );
      await assertFans(
        this.connection,
        input.fanIds,
        stored.statistics ?? [],
        stored.fanIds,
      );

      const kept = await this.readHistory(stored, session);
      const next = {
        ...stored.toJSON(),
        ...omitUndefined(input),
      } as unknown as IGame;
      const history = this.historyAfterSave(kept, next, editor.accountId, true);
      const updated = await this.gameModel
        .findOneAndUpdate(
          {
            ...this.checkedGame(_id, stored),
            status: EnumGameStatus.Published,
          },
          {
            $set: { ...omitUndefined(input), ...history.set },
            $inc: { version: 1 },
          },
          { returnDocument: 'after' },
        )
        .session(session)
        .exec();
      if (!updated) throw this.changedMeanwhile();

      await this.tellSaved(stored, updated, editor, history.sitting, session);
      return updated;
    });
  }

  async replace(_id: string, game: IGame, editor: Editor) {
    try {
      return await this.changeGames(async session => {
        const stored = await this.assertEditable(_id, game, editor, session);
        this.assertCalendar(game, stored);
        await assertStoryAuthor(
          this.connection,
          game.storyAuthorId,
          stored.storyAuthorId,
        );
        await assertFans(
          this.connection,
          game.fanIds,
          game.statistics ?? [],
          stored.fanIds,
        );
        await assertInvited(this.connection, game, stored.invited);
        const status = this.statusAfterSave(
          game,
          stored,
          game.statistics?.length ?? 0,
        );

        const creator = creatorAfterSave(
          { statistics: stored.statistics?.length ?? 0 },
          game.statistics?.length ?? 0,
          editor.accountId,
        );

        const kept = await this.readHistory(stored, session);
        const onlyAdditions = this.onlyAdditions(stored, { ...game, status });
        const updatedGame = await this.gameModel
          .findOneAndReplace(this.checkedGame(_id, stored), {
            ...game,
            skipReason: skipReasonOf({ ...game, status }),
            ...afterEdit(
              this.storedVotes(stored, status),
              editor.accountId,
              onlyAdditions,
            ),
            // What the body does not have and the server keeps (S13.15)
            ...((creator ?? stored.createdBy)
              ? { createdBy: creator ?? stored.createdBy }
              : {}),
            ...(stored.revoked ? { revoked: stored.revoked } : {}),
            createdAt: stored.get('createdAt') as Date | undefined,
            editors: [
              ...new Set([...(stored.editors ?? []), editor.accountId]),
            ],
            version: (stored.version ?? 1) + 1,
            lock: stored.lock,
            // The list is not a part of the content: its own routes change it
            todos: stored.todos ?? [],
            ...(stored.tagIds ? { tagIds: stored.tagIds } : {}),
          })
          .session(session)
          .exec();

        if (!updatedGame) throw this.changedMeanwhile();

        if (updatedGame.season !== game.season) {
          // The album keeps the season of the game on its photos (S15.3)
          await this.connection
            .model('Media')
            .updateMany(
              { gameId: new Types.ObjectId(_id) },
              { $set: { season: game.season } },
              { session },
            );
        }

        // Without `returnDocument: 'after'` Mongoose returns the previous version of the game
        const replaced = await this.gameModel
          .findOne({ _id, deletedAt: null })
          .session(session)
          .exec();

        const history = this.historyAfterSave(
          kept,
          replaced,
          editor.accountId,
          onlyAdditions,
        );
        await this.tellSaved(
          stored,
          replaced,
          editor,
          history.sitting,
          session,
        );

        return await this.runMetadataFlow(
          replaced.toJSON({
            flattenObjectIds: false,
          }) as unknown as WithId<IGame>,
          session,
          toSnapshot(updatedGame),
          // Not in the body: written anew with the replaced game
          history.set,
        );
      });
    } catch (error) {
      this.logger.error('Failed to replace game', { _id, error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException('Unexpected error occurred');
    }
  }

  /**
   * A new open item of the to-do list (S10.99). Not a change of the game: the version, the
   * lease and the confirmations stay, so a list is kept while another fills the statistics.
   */
  async addTodo(_id: string, accountId: string, input: GameTodoInput) {
    const game = await this.gameModel
      .findOne({ _id, deletedAt: null })
      .select('todos')
      .lean()
      .exec();
    if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    if ((game.todos ?? []).length >= MAX_TODOS) {
      throw new ConflictException(
        `The to-do list holds up to ${MAX_TODOS} items`,
      );
    }
    const todo = {
      id: randomUUID(),
      kind: input.kind ?? 'question',
      text: input.text,
      ...(input.step === undefined ? {} : { step: input.step }),
      place: input.place ?? '',
      ...(input.playerId === undefined ? {} : { playerId: input.playerId }),
      ...(input.goal === undefined ? {} : { goal: input.goal }),
      createdBy: accountId,
      createdByName: await this.nameOf(accountId),
      createdAt: new Date(),
      doneBy: null,
      doneByName: null,
      doneAt: null,
      doneReason: null,
      replies: [],
    };
    return await this.withTodos(_id, { $push: { todos: todo } }, {}, game => ({
      type: 'item',
      actor: accountId,
      game,
    }));
  }

  private async todoOf(_id: string, todoId: string) {
    const game = await this.gameModel
      .findOne({ _id, deletedAt: null, 'todos.id': todoId })
      .select('todos')
      .lean()
      .exec();
    const todo = game?.todos?.find(x => x.id === todoId);
    if (!todo) throw new NotFoundException('The item is not found');
    return todo;
  }

  private async replyOf(accountId: string, text: string) {
    return {
      id: randomUUID(),
      text,
      createdBy: accountId,
      createdByName: await this.nameOf(accountId),
      createdAt: new Date(),
    };
  }

  /** A reply under an open item (S10.157); like the item, it is no change of the game. */
  async replyTodo(
    _id: string,
    todoId: string,
    accountId: string,
    input: GameTodoReplyInput,
  ) {
    const todo = await this.todoOf(_id, todoId);
    if (todo.doneAt) throw new ConflictException('The item is closed');
    if ((todo.replies ?? []).length >= GAME_TODO_REPLIES_MAX) {
      throw new ConflictException(
        `An item holds up to ${GAME_TODO_REPLIES_MAX} replies`,
      );
    }
    const reply = await this.replyOf(accountId, input.text);
    return await this.withTodos(
      _id,
      { $push: { 'todos.$.replies': reply } },
      { 'todos.id': todoId },
      game => ({
        type: 'reply',
        actor: accountId,
        game,
        itemBy: todo.createdBy,
      }),
    );
  }

  /**
   * Closes an item or opens it again: its author, or the admin with a reason (S10.157). The words
   * are changed only by the author.
   */
  async patchTodo(
    _id: string,
    todoId: string,
    { accountId, isAdmin }: { accountId: string; isAdmin: boolean },
    patch: GameTodoPatch,
  ) {
    const todo = await this.todoOf(_id, todoId);
    if (patch.text !== undefined && todo.createdBy !== accountId) {
      throw new ForbiddenException('Only its author changes the words');
    }
    const closing = todoClosing(todo, accountId, isAdmin);
    if (patch.done !== undefined && closing === 'no') {
      throw new ForbiddenException('Only its author closes or opens the item');
    }
    if (
      patch.done !== undefined &&
      closing === 'with-reason' &&
      !patch.reason
    ) {
      throw new BadRequestException(
        'Give a reason to close or open the item of another person',
      );
    }
    const reason = closing === 'with-reason' ? patch.reason : undefined;
    const set: Record<string, unknown> = {};
    const push: Record<string, unknown> = {};
    if (patch.text !== undefined) set['todos.$.text'] = patch.text;
    if (patch.done === true && !todo.doneAt) {
      set['todos.$.doneAt'] = new Date();
      set['todos.$.doneBy'] = accountId;
      set['todos.$.doneByName'] = await this.nameOf(accountId);
      set['todos.$.doneReason'] = reason ?? null;
    }
    if (patch.done === false && todo.doneAt) {
      set['todos.$.doneAt'] = null;
      set['todos.$.doneBy'] = null;
      set['todos.$.doneByName'] = null;
      set['todos.$.doneReason'] = null;
      // An open item has no "closed by": the reason of the admin stays as his reply
      if (reason) {
        push['todos.$.replies'] = await this.replyOf(accountId, reason);
      }
    }
    if (!Object.keys(set).length) return await this.withTodos(_id, null, {});
    return await this.withTodos(
      _id,
      { $set: set, ...(Object.keys(push).length ? { $push: push } : {}) },
      { 'todos.id': todoId },
      game =>
        'todos.$.doneAt' in set
          ? {
              // Opened again by the admin: his reason is a reply under the item
              type: patch.done ? 'closed' : 'reply',
              actor: accountId,
              game,
              itemBy: todo.createdBy,
            }
          : null,
    );
  }

  /** Writes the list, and in the same transaction who is told of it (S10.159). */
  private async withTodos(
    _id: string,
    update: mongoose.UpdateQuery<Game> | null,
    filter: Record<string, unknown>,
    newsOf: (game: IGame) => GameNews | null = () => null,
  ) {
    if (!update) {
      const game = await this.gameModel
        .findOne({ _id, deletedAt: null })
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      return game;
    }
    return await this.transactions.run(async session => {
      const game = await this.gameModel
        .findOneAndUpdate({ _id, deletedAt: null, ...filter }, update, {
          returnDocument: 'after',
          timestamps: false,
          session,
        })
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      const news = newsOf(game);
      if (news) await this.notifications.tell(_id, news, session);
      return game;
    });
  }

  /** 400 for a game that breaks a rule of a published one. */
  private assertPublishable(game: object) {
    // The rules of a published game: one captain per team, a position for everybody,
    // the half-time and the order of the goals, from S26/27 the halves too (P-01…P-10,
    // docs/specs/halves.md)
    // Plain JSON: the ids of the teams and of the players are strings, as the rules expect
    const plain = JSON.parse(JSON.stringify(game));
    const violations = gameRuleViolations({
      status: EnumGameStatus.Published,
      kind: plain.kind,
      season: plain.season,
      halfTimeAfter: plain.halfTimeAfter,
      events: plain.events,
      teams: plain.teams,
      statistics: plain.statistics,
    });
    if (violations.length) {
      throw new BadRequestException(
        [...new Set(violations.map(v => GAME_RULE_MESSAGES[v.rule]))].join(
          '; ',
        ),
      );
    }
    // The written final score against the table (GLOSSARY: Сверка счёта, S10.85)
    const mismatches = scoreMismatches(plain);
    if (mismatches.length) {
      throw new BadRequestException(
        `The final score differs from the statistics: ${mismatches
          .map(m => `statistics ${m.table}, final score ${m.written}`)
          .join('; ')}`,
      );
    }
  }

  /**
   * A person confirms a draft as filled in correctly. The second confirmation of
   * another person publishes the game in the same transaction (S10.35). The vote is for
   * the version he saw: a game changed since then answers 412 (S13.6). The lease of another
   * person does not stop the vote (ADR 0015); only the publication ends it. A friendly game is
   * published by the first vote (S10.227).
   */
  async confirm(_id: string, accountId: string, ifMatch?: string) {
    return await this.changeGames(async session => {
      const game = await this.gameModel
        .findOne({ _id, deletedAt: null })
        .session(session)
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      await this.assertSeasonOpen(game, session);
      this.assertSeen(game, ifMatch);
      const refused = confirmationRefusal(game, accountId);
      if (refused === 'status') {
        throw new ConflictException(
          'Only a draft or a game on review is confirmed',
        );
      }
      if (refused === 'twice') {
        throw new ConflictException('You have already confirmed this game');
      }
      if (refused === 'todos') {
        throw new ConflictException(
          `Close the open items of the to-do list first: ${openTodos(game.todos)} open`,
        );
      }
      if (refused === 'author-first') {
        throw new ConflictException(
          'The creator of the game confirms it first and sends it to review',
        );
      }

      this.assertPublishable(game.toJSON());

      const confirmations = [
        ...(game.confirmations ?? []).map(c => ({
          accountId: c.accountId,
          name: c.name,
          at: c.at,
        })),
        { accountId, name: await this.nameOf(accountId), at: new Date() },
      ];
      const status = statusAfterConfirmation(game, accountId);
      const { versions, votes } = await this.readHistory(game, session);

      const updated = await this.gameModel
        .findOneAndUpdate(
          { _id },
          {
            $set: {
              confirmations,
              status,
              // The vote is for the last version, and the next change begins a new one (S10.158)
              history: closeVersion(versions).map(recordOf),
              historyVotes: latestVotes(votes, accountId, versions.at(-1)!.n),
              // The creator has seen the change that was sent back to him
              ...(gameAuthor(game) === accountId ? { returnedBy: null } : {}),
              // A published game is not edited: the lease of the editor ends with it (S8.31)
              ...(status === EnumGameStatus.Published ? { lock: null } : {}),
            },
          },
          { returnDocument: 'after' },
        )
        .session(session)
        .exec();

      await this.tellState(game, updated, accountId, session);
      return await this.runMetadataFlow(
        updated.toJSON({ flattenObjectIds: false }) as unknown as WithId<IGame>,
        session,
        toSnapshot(game),
      );
    });
  }

  /**
   * A person takes his own confirmation back: the creator's takes the game back to a draft,
   * a checker's leaves it on review (a published game goes back there too, S10.142).
   */
  async unconfirm(_id: string, accountId: string) {
    return await this.changeGames(async session => {
      const game = await this.gameModel
        .findOne({ _id, deletedAt: null })
        .session(session)
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      await this.assertSeasonOpen(game, session);
      if (!(game.confirmations ?? []).some(c => c.accountId === accountId)) {
        throw new NotFoundException('You have not confirmed this game');
      }

      const updated = await this.gameModel
        .findOneAndUpdate(
          { _id },
          {
            $set: afterUnconfirm(
              {
                status: game.status,
                createdBy: game.createdBy,
                editors: game.editors,
                confirmations: (game.confirmations ?? []).map(c => ({
                  accountId: c.accountId,
                  name: c.name,
                  at: c.at,
                })),
              },
              accountId,
            ),
          },
          { returnDocument: 'after' },
        )
        .session(session)
        .exec();

      await this.tellState(game, updated, accountId, session);
      return await this.runMetadataFlow(
        updated.toJSON({ flattenObjectIds: false }) as unknown as WithId<IGame>,
        session,
        toSnapshot(game),
      );
    });
  }

  /** The publication is taken back with a reason: a draft, no confirmations, out of the ratings. */
  async revoke(_id: string, accountId: string, reason: string) {
    return await this.changeGames(async session => {
      const game = await this.gameModel
        .findOne({ _id, deletedAt: null })
        .session(session)
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      await this.assertSeasonOpen(game, session);
      if (game.status !== EnumGameStatus.Published) {
        throw new ConflictException('Only a published game is revoked');
      }
      const { versions, votes } = await this.readHistory(game, session);

      const updated = await this.gameModel
        .findOneAndUpdate(
          { _id },
          {
            $set: {
              status: EnumGameStatus.Draft,
              confirmations: [],
              revoked: { reason, accountId, at: new Date() },
              history: closeVersion(versions).map(recordOf),
              historyVotes: votes,
              returnedBy: null,
            },
          },
          { returnDocument: 'after' },
        )
        .session(session)
        .exec();

      await this.tellState(game, updated, accountId, session);
      return await this.runMetadataFlow(
        updated.toJSON({ flattenObjectIds: false }) as unknown as WithId<IGame>,
        session,
        toSnapshot(game),
      );
    });
  }

  /**
   * The games deleted before S10.156, the newest first: for the admin who restores one. A game is
   * not deleted any more: it is corrected, revoked or marked as a skipped week.
   */
  async findDeleted() {
    return await this.gameModel
      .find({ deletedAt: { $ne: null } })
      .sort({ deletedAt: -1 })
      .limit(MAX_GAMES_LIMIT)
      .exec();
  }

  /** A deleted game comes back as a draft: two people confirm it again. */
  async restore(_id: string) {
    const deleted = await this.gameModel
      .findOne({ _id, deletedAt: { $ne: null } })
      .select('season kind')
      .lean()
      .exec();
    if (deleted) await this.assertSeasonOpen(deleted);
    const restored = await this.gameModel
      .findOneAndUpdate(
        { _id, deletedAt: { $ne: null } },
        { $unset: { deletedAt: '' }, $inc: { version: 1 } },
        { returnDocument: 'after' },
      )
      .exec();
    if (!restored) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    this.publishedGames.clear();
    return restored;
  }

  /**
   * The versions of a game and the last votes, apart from the game: they are heavy. A game saved
   * before the history began starts with itself as the first version, nobody's, and the votes it
   * has are for that version (S10.158).
   */
  private async readHistory(game: StoredGame, session: ClientSession) {
    const found = await this.gameModel
      .findById(game._id)
      .select('history historyVotes')
      .session(session)
      .lean()
      .exec();
    if (found?.history?.length) {
      return {
        game,
        versions: found.history.map(versionOf),
        votes: (found.historyVotes ?? []) as VersionVote[],
      };
    }
    const at = (game.updatedAt ?? new Date()).toISOString();
    const first: GameVersion = {
      n: 1,
      by: null,
      startedAt: at,
      at,
      closed: true,
      content: contentOf(game),
    };
    return {
      game,
      versions: [first],
      votes: (game.confirmations ?? []).map(c => ({
        accountId: c.accountId,
        n: first.n,
      })),
    };
  }

  /** What a save writes about the history: the last version goes on or a new one begins. */
  private historyAfterSave(
    kept: {
      game: IGame;
      versions: GameVersion[];
      votes: VersionVote[];
    } | null,
    saved: IGame,
    accountId: string,
    onlyAdditions = false,
  ): { set: Partial<IGame>; sitting: string | null } {
    const versions = kept?.versions ?? [];
    const at = new Date().toISOString();
    const next = recordVersion(
      versions,
      {
        content: contentOf(saved),
        by: accountId,
        at,
      },
      kept?.votes.map(v => v.n),
    );
    const last = next.at(-1);
    return {
      // The version this save went into; none when it changed nothing or took its changes back
      sitting:
        last && last.by === accountId && last.at === at
          ? `${last.by}|${last.startedAt}`
          : null,
      set: {
        history: next.map(recordOf),
        historyVotes: kept?.votes ?? [],
        ...(kept
          ? {
              returnedBy:
                next === versions
                  ? (kept.game.returnedBy ?? null)
                  : returnedAfterEdit(kept.game, accountId, onlyAdditions),
            }
          : null),
      },
    };
  }

  /** Who is told of a save (S10.159), in its transaction. */
  private async tellSaved(
    before: IGame,
    after: IGame,
    { accountId }: Editor,
    sitting: string | null,
    session: ClientSession,
  ) {
    await this.notifications.tell(
      String((after as StoredGame)._id),
      { type: 'saved', actor: accountId, before, after, changed: !!sitting },
      session,
      sitting ?? undefined,
    );
  }

  /** Who is told of a vote, of a vote taken back and of a revoke. */
  private async tellState(
    before: IGame,
    after: IGame,
    actor: string,
    session: ClientSession,
  ) {
    await this.notifications.tell(
      String((after as StoredGame)._id),
      { type: 'state', actor, before, after },
      session,
    );
  }

  /** The versions of a game with their changes, and what changed since my last vote (S10.158). */
  async history(_id: string, accountId: string): Promise<GameHistoryDTO> {
    const game = await this.gameModel
      .findOne({ _id, deletedAt: null })
      .select('history historyVotes')
      .lean()
      .exec();
    if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    const versions = (game.history ?? []).map(versionOf);
    // The names are made for the answer: a renamed person is shown by the new name
    const people = await this.userModel
      .find({
        _id: {
          $in: [...new Set(versions.map(v => v.by))]
            .filter(id => id && Types.UUID.isValid(id))
            .map(id => new Types.UUID(id!)),
        },
      })
      .select('name')
      .lean()
      .exec();
    const names = new Map(people.map(p => [String(p._id), p.name]));
    const votedFor =
      (game.historyVotes ?? []).find(v => v.accountId === accountId)?.n ?? null;
    return {
      versions: versionSteps(versions).map(({ version, changes }) => ({
        n: version.n,
        by: version.by,
        name: version.by ? names.get(version.by) || 'Someone' : '',
        startedAt: version.startedAt,
        at: version.at,
        changes,
      })),
      votedFor,
      since:
        votedFor === null
          ? null
          : (changesSince(versions, votedFor)?.map(
              ({ field, playerId, teamId, goal, before, after, n }) => ({
                field,
                playerId,
                teamId,
                goal,
                before,
                after,
                n,
              }),
            ) ?? null),
    };
  }

  /** One transaction that changes games; the statistics are calculated anew after it (S13.8). */
  private async changeGames<T>(
    work: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.transactions.run(work);
    } finally {
      this.publishedGames.clear();
    }
  }

  private async runMetadataFlow(
    game: WithId<IGame>,
    session?: ClientSession,
    before: GameSnapshot | null = null,
    set: Partial<IGame> = {},
  ): Promise<WithId<IGame>> {
    // A skipped week (S10.18) and a game that is only a note yet (S10.40) have no teams data
    let update: Record<string, unknown> = {
      $set: set,
      $unset: { metadata: '' },
    };
    if (game.status !== EnumGameStatus.Skipped && game.statistics.length) {
      const metadata = this.calculateGameMetadata(game);
      const players = this.recalculateGamePlayersMetadata({
        ...game,
        metadata,
      });
      // Kept while the game stays published; the publication counts it below
      const forecast = countsInLeague(game)
        ? before?.metadata?.forecast
        : undefined;
      update = {
        $set: {
          ...set,
          metadata: { ...metadata, players, ...(forecast ? { forecast } : {}) },
        },
      };
    }
    const gameWithMetadata = await this.gameModel
      .findOneAndUpdate({ _id: game.id }, update, { returnDocument: 'after' })
      .session(session ?? null)
      .exec();

    // The contribution of the old version is subtracted, of the new one added (ADR 0017)
    await this.playerMetadata.applyGameChange(
      { before, after: toSnapshot(gameWithMetadata) },
      session,
    );

    if (countsInLeague(before) === countsInLeague(game))
      return gameWithMetadata.toJSON();

    // The game came into the league or left it: its forecast and the ones that knew of it (S10.236)
    await this.forecasts.refreshFrom(game, session);
    const refreshed = await this.gameModel
      .findById(game.id)
      .session(session ?? null)
      .exec();
    return refreshed.toJSON();
  }

  private calculateGameMetadata(game: IGame): IGameMetadata {
    this.logger.info('Calculate game metadata', {
      season: game.season,
      number: game.number,
    });

    try {
      return calculateGameMetadata(game);
    } catch (error) {
      if (error instanceof GameMetadataError) {
        throw error.code === 'CAPTAINS_COUNT'
          ? new BadRequestException(error.message)
          : new InternalServerErrorException(error.message);
      }
      throw error;
    }
  }

  private recalculateGamePlayersMetadata(
    game: IGame,
  ): Record<string, IPlayerGameResultMetadata> {
    const players = {};
    for (const stat of game.statistics) {
      players[stat.playerId.toString()] =
        this.calculatePlayerGameResultMetadata(stat.playerId.toString(), game);
    }
    return players;
  }

  private calculatePlayerGameResultMetadata(
    playerId: string,
    game: WithId<IGame>,
  ): IPlayerGameResultMetadata {
    this.logger.info('Calculate player game result metadata', {
      _id: playerId,
    });

    const metadata = calculatePlayerGameResultMetadata(playerId, game);
    if (metadata.errors.length) {
      this.logger.error('Player game result metadata crashed', {
        _id: playerId,
        errors: metadata.errors,
      });
    }

    return metadata;
  }
}
