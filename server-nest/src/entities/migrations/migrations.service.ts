import { ROLE_RANK } from '@sfl/domain';
import type { CareerForms, RankedRole } from '@sfl/domain';
import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isDeepStrictEqual } from 'node:util';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  formAfterGame,
  gameForecast,
  GameMetadataError,
} from '@sfl/domain';
import {
  EnumPlayerPositionDetail,
  hasPositions,
  type GameForecast,
} from '@sfl/schemas';
import { Model, Types } from 'mongoose';
import { FileLoggerService } from 'src/shared/services/logger.service';
import {
  EnumGameStatus,
  Game,
  IGame,
  IGameMetadata,
} from '../games/game.schema';
import { Player } from '../players';
import { KNOWN_MIGRATIONS, MigrationRecord } from './migration-record.schema';
import { User } from '../users';
import {
  GameOverrides,
  PlayerMetadataService,
  TransactionService,
} from '../statistics';

/** Old direction → side of the pitch (S10.113, ADR 0032); the left flank is the sea by convention. */
const SEA_DUNE_DIRECTIONS: Readonly<Record<string, EnumPlayerPositionDetail>> =
  {
    LB: EnumPlayerPositionDetail.Sea,
    LM: EnumPlayerPositionDetail.Sea,
    LF: EnumPlayerPositionDetail.Sea,
    CB: EnumPlayerPositionDetail.Center,
    CM: EnumPlayerPositionDetail.Center,
    CF: EnumPlayerPositionDetail.Center,
    RB: EnumPlayerPositionDetail.Dune,
    RM: EnumPlayerPositionDetail.Dune,
    RF: EnumPlayerPositionDetail.Dune,
    DM: EnumPlayerPositionDetail.Hold,
    AM: EnumPlayerPositionDetail.Attack,
  };

/** The documents `ensure-roles` creates (ADR 0030). */
const ROLE_DESCRIPTIONS: Record<RankedRole, string> = {
  ADMIN: 'Admin',
  EDITOR: 'Editor: enters the data of the league',
  MODERATOR: 'Moderator: checks games and comments',
  USER: 'User',
};

/** Old name of a field of `games.statistics[]` → the football term (S10.87). */

const FOOTBALL_TERMS: Record<string, string> = {
  passes: 'assists',
  goalsByLeg: 'goalsByFoot',
  goalsByAuto: 'goalsByOwn',
  isTransfer: 'isDual',
};

/** Games per transaction: short transactions, not one giant one (ADR 0017, S3.5). */
const GAMES_PER_TRANSACTION = 10;

export interface RecalculateGamesOptions {
  /** Without it the run only reports what would change (S3.14). */
  apply: boolean;
}

/** Only the rules of a game; a failed write is a `failedBatches` entry. */
export type SkipReason =
  'CAPTAINS_COUNT' | 'UNKNOWN_TEAM' | 'MISSING_POSITION' | 'INVALID_GAME';

export interface SkippedGame {
  gameId: string;
  season: number;
  number: number;
  reason: SkipReason;
  message: string;
}

export interface FailedBatch {
  gameIds: string[];
  error: string;
}

export interface RecalculateGamesReport {
  applied: boolean;
  gamesTotal: number;
  /** Games whose stored metadata is changed (applied) or would be (dry run). */
  gamesChanged: number;
  /** Players whose season or career totals are, or would be, changed. */
  playersChanged: number;
  skipped: SkippedGame[];
  failedBatches: FailedBatch[];
  seasons: { seasonId: number; playersChanged: number }[];
}

interface PlannedGame {
  id: string;
  season: number;
  number: number;
  metadata: IGameMetadata;
}

const plain = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

@Injectable()
export class MigrationsService {
  constructor(
    @InjectModel(Player.name)
    private playerModel: Model<Player>,

    @InjectModel(Game.name)
    private gameModel: Model<IGame>,

    @InjectModel(User.name)
    private userModel: Model<User>,

    @InjectModel(MigrationRecord.name)
    private recordModel: Model<MigrationRecord>,

    private readonly playerMetadata: PlayerMetadataService,

    private readonly transactions: TransactionService,

    private readonly logger: FileLoggerService,
  ) {}

  /**
   * Writes the ledger entry of a migration that was applied (never for a dry run, and not
   * from `db:adapt`, which works on a local copy). Counts only.
   */
  async record(name: string, report: object): Promise<void> {
    const summary: Record<string, number | boolean> = {};
    for (const [key, value] of Object.entries(report)) {
      if (typeof value === 'number' || typeof value === 'boolean')
        summary[key] = value;
      else if (Array.isArray(value)) summary[key] = value.length;
    }
    const now = new Date();
    await this.recordModel
      .updateOne(
        { _id: name } as never,
        {
          $set: { lastAppliedAt: now, lastReport: summary },
          $setOnInsert: { firstAppliedAt: now },
          $inc: { runs: 1 },
        },
        { upsert: true },
      )
      .exec();
  }

  /** What was applied and what was not: the known migrations next to the ledger. */
  async status() {
    const records = await this.recordModel.find().lean().exec();
    const byName = new Map(records.map(r => [String(r._id), r]));
    return KNOWN_MIGRATIONS.map(known => {
      const r = byName.get(known.name);
      return {
        ...known,
        applied: !!r,
        runs: r?.runs ?? 0,
        firstAppliedAt: r?.firstAppliedAt ?? null,
        lastAppliedAt: r?.lastAppliedAt ?? null,
        lastReport: r?.lastReport ?? null,
      };
    });
  }

  /**
   * S10.88: the forward role was stored as `FRWD`, it is `FWD` now (ADR 0024). Renames the
   * value in `players.position` and in every row of `games.statistics`. The direction
   * (`positionDetail`) is not guessed: old rows keep none. Raw collection writes, because
   * the model no longer knows the old value. Idempotent; dry run unless `apply`. The
   * stored metadata of the games (`hasPosition`) is rebuilt by `recalculateGames` after it.
   */
  async migratePositions({ apply }: { apply: boolean }) {
    const OLD = 'FRWD';
    const NEW = 'FWD';
    const players = this.playerModel.collection;
    const games = this.gameModel.collection;

    const playersFound = await players.countDocuments({ position: OLD });
    const gamesFound = await games.countDocuments({
      'statistics.position': OLD,
    });
    const [{ rows = 0 } = {}] = await games
      .aggregate<{ rows: number }>([
        { $unwind: '$statistics' },
        { $match: { 'statistics.position': OLD } },
        { $count: 'rows' },
      ])
      .toArray();

    let playersChanged = 0;
    let gamesChanged = 0;
    if (apply) {
      playersChanged = (
        await players.updateMany({ position: OLD }, { $set: { position: NEW } })
      ).modifiedCount;
      gamesChanged = (
        await games.updateMany(
          { 'statistics.position': OLD },
          { $set: { 'statistics.$[row].position': NEW } },
          { arrayFilters: [{ 'row.position': OLD }] },
        )
      ).modifiedCount;
      this.logger.info('Positions migrated', { playersChanged, gamesChanged });
    }

    return {
      applied: apply,
      players: playersFound,
      games: gamesFound,
      statisticRows: rows,
      playersChanged,
      gamesChanged,
    };
  }

  /**
   * S10.107, ADR 0031: the position is stored for every half. Every row of
   * `games.statistics` without `halves` gets both halves in its position (a dual player of
   * the seasons before S26/27 too: their rule does not count by halves). Rows that have
   * `halves` are skipped. Raw collection writes; idempotent; dry run unless `apply`. The
   * metadata of the games is rebuilt by `recalculate-games` after it.
   */
  async splitPositionsByHalf({ apply }: { apply: boolean }) {
    const games = this.gameModel.collection;
    const withoutHalves = { 'statistics.halves': { $exists: false } };
    const gamesFound = await games.countDocuments({
      statistics: { $elemMatch: { halves: { $exists: false } } },
    });
    const [{ rows = 0 } = {}] = await games
      .aggregate<{ rows: number }>([
        { $unwind: '$statistics' },
        { $match: withoutHalves },
        { $count: 'rows' },
      ])
      .toArray();

    let gamesChanged = 0;
    if (apply) {
      const half = {
        position: { $ifNull: ['$$row.position', null] },
        positionDetail: { $ifNull: ['$$row.positionDetail', null] },
      };
      gamesChanged = (
        await games.updateMany(
          { statistics: { $elemMatch: { halves: { $exists: false } } } },
          [
            {
              $set: {
                statistics: {
                  $map: {
                    input: '$statistics',
                    as: 'row',
                    in: {
                      $cond: [
                        { $eq: [{ $type: '$$row.halves' }, 'missing'] },
                        {
                          $mergeObjects: [
                            '$$row',
                            { halves: [half, half], injuredInHalf: null },
                          ],
                        },
                        '$$row',
                      ],
                    },
                  },
                },
              },
            },
          ],
        )
      ).modifiedCount;
      this.logger.info('Positions split by half', { gamesChanged });
    }

    return {
      applied: apply,
      games: gamesFound,
      statisticRows: rows,
      gamesChanged,
    };
  }

  /**
   * S10.113, ADR 0032: directions are sides of the pitch now. Renames the old codes in
   * `players.positionDetail` and in every row of `games.statistics`: the left flank becomes
   * the sea (by convention: nobody wrote down the ends), the right one the dune, `DM` holds,
   * `AM` attacks, the centre stays the centre. A value it does not know is counted, not
   * touched. Raw collection writes, because the model no longer knows the old codes.
   * Idempotent; dry run unless `apply`.
   */
  async positionsSeaDune({ apply }: { apply: boolean }) {
    const players = this.playerModel.collection;
    const games = this.gameModel.collection;
    const oldCodes = Object.keys(SEA_DUNE_DIRECTIONS);
    const known = new Set<unknown>([
      ...oldCodes,
      ...Object.values(EnumPlayerPositionDetail),
      null,
    ]);

    const countBy = async (
      collection: typeof players,
      pipeline: Record<string, unknown>[],
    ): Promise<Record<string, number>> => {
      const rows = await collection
        .aggregate<{ _id: unknown; n: number }>(pipeline)
        .toArray();
      return Object.fromEntries(rows.map(r => [String(r._id), r.n]));
    };
    const playersBy = await countBy(players, [
      { $match: { positionDetail: { $exists: true } } },
      { $group: { _id: '$positionDetail', n: { $sum: 1 } } },
    ]);
    const rowsBy = await countBy(games, [
      { $unwind: '$statistics' },
      { $match: { 'statistics.positionDetail': { $exists: true } } },
      { $group: { _id: '$statistics.positionDetail', n: { $sum: 1 } } },
    ]);
    const pick = (by: Record<string, number>, codes: string[]) =>
      Object.fromEntries(codes.filter(c => by[c]).map(c => [c, by[c]]));
    const unknown = [
      ...new Set(
        [...Object.keys(playersBy), ...Object.keys(rowsBy)].filter(
          c => !known.has(c === 'null' ? null : c),
        ),
      ),
    ];

    const report = {
      applied: apply,
      players: pick(playersBy, oldCodes),
      statisticRows: pick(rowsBy, oldCodes),
      games: await games.countDocuments({
        'statistics.positionDetail': { $in: oldCodes },
      }),
      unknown,
      playersChanged: 0,
      gamesChanged: 0,
    };
    if (apply) {
      const changedGames = new Set<string>();
      for (const [from, to] of Object.entries(SEA_DUNE_DIRECTIONS)) {
        report.playersChanged += (
          await players.updateMany(
            { positionDetail: from },
            { $set: { positionDetail: to } },
          )
        ).modifiedCount;
        const touched = await games
          .find(
            { 'statistics.positionDetail': from },
            { projection: { _id: 1 } },
          )
          .toArray();
        touched.forEach(g => changedGames.add(String(g._id)));
        await games.updateMany(
          { 'statistics.positionDetail': from },
          { $set: { 'statistics.$[row].positionDetail': to } },
          { arrayFilters: [{ 'row.positionDetail': from }] },
        );
      }
      report.gamesChanged = changedGames.size;
      this.logger.info('Directions moved to sea and dune', report);
    }
    return report;
  }

  /**
   * S10.89: `createdBy` is new; a game saved before it gets the first of its `editors`
   * (the list starts with the account that created the game and only grows at its end).
   * A game without editors stays without an author. Idempotent; dry run unless `apply`.
   */
  async setGameAuthor({ apply }: { apply: boolean }) {
    const games = this.gameModel.collection;
    const missing = {
      createdBy: { $exists: false },
      'editors.0': { $exists: true },
    };
    const found = await games.countDocuments(missing);

    let gamesChanged = 0;
    if (apply && found) {
      gamesChanged = (
        await games.updateMany(missing, [
          { $set: { createdBy: { $arrayElemAt: ['$editors', 0] } } },
        ])
      ).modifiedCount;
      this.logger.info('Game authors set', { gamesChanged });
    }
    return { applied: apply, games: found, gamesChanged };
  }

  /**
   * S10.98: the round review gets its own fields. A game not migrated yet has no
   * `kornatovskyNote`: its `link` becomes `kornatovskyLink`, and the old `note`,
   * `description` (it held the text of the site) and both `notes` join into
   * `kornatovskyNote` (empty parts and repeats dropped, a blank line between them);
   * `description` starts empty for the story of the game. `link`, `note` and `notes`
   * are removed. A game saved by the new code keeps its story. Idempotent; dry run
   * unless `apply`.
   */
  async moveRoundReview({ apply }: { apply: boolean }) {
    const games = this.gameModel.collection;
    const old = {
      $or: [
        { kornatovskyNote: { $exists: false } },
        ...['link', 'note', 'notes'].map(field => ({
          [field]: { $exists: true },
        })),
      ],
    };
    const found = await games.countDocuments(old);

    let gamesChanged = 0;
    let withLink = 0;
    let withText = 0;
    if (apply && found) {
      const textOf = (value: unknown) =>
        typeof value === 'string' ? value.trim() : '';
      const ops = [];
      for await (const game of games.find(old)) {
        const fresh = !('kornatovskyNote' in game);
        const parts: string[] = [];
        for (const part of [
          game.kornatovskyNote,
          game.note,
          fresh ? game.description : '',
          ...(Array.isArray(game.notes) ? game.notes : []),
        ].map(textOf))
          if (part && !parts.includes(part)) parts.push(part);
        const link = textOf(game.kornatovskyLink) || textOf(game.link);
        if (link) withLink += 1;
        if (parts.length) withText += 1;
        ops.push({
          updateOne: {
            filter: { _id: game._id },
            update: {
              $set: {
                kornatovskyLink: link,
                kornatovskyNote: parts.join('\n\n'),
                ...(fresh ? { description: '' } : {}),
              },
              $unset: { link: '', note: '', notes: '' },
            },
          },
        });
      }
      gamesChanged = (await games.bulkWrite(ops)).modifiedCount;
      this.logger.info('Round reviews moved', { gamesChanged });
    }
    return { applied: apply, games: found, gamesChanged, withLink, withText };
  }

  /**
   * S10.142: a draft confirmed by its creator is on review. The creator's vote stays; a vote
   * of another person given before (two who both filled it could not publish then) is
   * dropped, so the migration publishes nothing: the checker confirms again. Through the
   * collection, one pipeline update. Idempotent; dry run unless `apply`.
   */
  async gameReviewStatus({ apply }: { apply: boolean }) {
    const games = this.gameModel.collection;
    const author = {
      $ifNull: ['$createdBy', { $arrayElemAt: ['$editors', 0] }],
    };
    const confirmedByAuthor = {
      status: EnumGameStatus.Draft,
      $expr: {
        $in: [author, { $ifNull: ['$confirmations.accountId', []] }],
      },
    };
    const report = {
      applied: apply,
      games: await games.countDocuments(confirmedByAuthor),
      gamesChanged: 0,
    };
    if (apply && report.games) {
      report.gamesChanged = (
        await games.updateMany(confirmedByAuthor, [
          {
            $set: {
              status: EnumGameStatus.Review,
              confirmations: {
                $filter: {
                  input: '$confirmations',
                  cond: { $eq: ['$$this.accountId', author] },
                },
              },
            },
          },
        ])
      ).modifiedCount;
      this.logger.info('Games on review', report);
    }
    return report;
  }

  /**
   * S10.135: the captain is who led a team in a game, so the hand-set `isCaptain`
   * leaves the player cards (the field is gone from the schema). Through the
   * collection, not the model, so strict mode does not hide the field. Idempotent;
   * dry run unless `apply`.
   */
  async dropPlayerCaptainFlag({ apply }: { apply: boolean }) {
    const players = this.playerModel.collection;
    const flagged = { isCaptain: { $exists: true } };
    const report = {
      applied: apply,
      players: await players.countDocuments(flagged),
      playersChanged: 0,
    };
    if (apply) {
      report.playersChanged = (
        await players.updateMany(flagged, { $unset: { isCaptain: '' } })
      ).modifiedCount;
      this.logger.info('Player captain flag dropped', report);
    }
    return report;
  }

  /**
   * S10.155: the nickname is of the person, not of the player. The nickname of a player is
   * copied to his user when the user has none. An own nickname of the user that differs
   * stays (`conflicts`), a nickname another person already has is not copied (`taken`,
   * the unique index ignores case), a "Former player ..." is not a nickname of anybody
   * (`anonymized`). Idempotent; dry run unless `apply`.
   */
  async copyNicknameToUser({ apply }: { apply: boolean }) {
    const players = await this.playerModel.collection
      .find({ user: { $ne: null } }, { projection: { nickname: 1, user: 1 } })
      .toArray();
    const users = this.playerModel.db.collection('users');
    const people = await users
      .find({}, { projection: { nickname: 1 } })
      .toArray();
    const key = (v: unknown) => String(v);
    const fold = (s: string) => s.trim().toLocaleLowerCase('en');
    const nickOf = new Map(
      people.map(u => [key(u._id), (u.nickname as string | undefined)?.trim()]),
    );
    const owner = new Map<string, string>();
    for (const [id, nick] of nickOf) if (nick) owner.set(fold(nick), id);

    const report = {
      applied: apply,
      players: players.length,
      toCopy: 0,
      same: 0,
      anonymized: 0,
      conflicts: [] as {
        playerId: string;
        nickname: string;
        userNickname: string;
      }[],
      taken: [] as { playerId: string; nickname: string }[],
      usersChanged: 0,
    };
    const copies: { userId: unknown; nickname: string }[] = [];
    for (const p of players) {
      const nickname = String(p.nickname ?? '').trim();
      const userId = key(p.user);
      const own = nickOf.get(userId);
      if (!nickname || nickname.startsWith('Former player')) {
        report.anonymized++;
      } else if (own && fold(own) === fold(nickname)) {
        report.same++;
      } else if (own) {
        report.conflicts.push({
          playerId: String(p._id),
          nickname,
          userNickname: own,
        });
      } else if (
        owner.has(fold(nickname)) &&
        owner.get(fold(nickname)) !== userId
      ) {
        report.taken.push({ playerId: String(p._id), nickname });
      } else {
        owner.set(fold(nickname), userId);
        copies.push({ userId: p.user, nickname });
      }
    }
    report.toCopy = copies.length;

    if (apply && copies.length) {
      report.usersChanged = (
        await users.bulkWrite(
          copies.map(c => ({
            updateOne: {
              filter: { _id: c.userId as never },
              update: { $set: { nickname: c.nickname } },
            },
          })),
        )
      ).modifiedCount;
      this.logger.info('Nicknames copied to users', {
        ...report,
        conflicts: report.conflicts.length,
        taken: report.taken.length,
      });
    }
    return report;
  }

  /**
   * S10.95: the nickname is of the person, so `players.nickname` goes away. One that would be
   * lost, because the person has no nickname (`kept`, see `taken` of `copyNicknameToUser`), stays
   * in the database until the staff write it to the person. The report also names the people the
   * site cannot call by a name and a surname, and the namesakes. Idempotent; dry run unless `apply`.
   */
  async dropPlayerNickname({ apply }: { apply: boolean }) {
    const players = this.playerModel.collection;
    const stored = await players
      .find({}, { projection: { nickname: 1, user: 1, number: 1 } })
      .toArray();
    const people = new Map(
      (
        await this.playerModel.db
          .collection('users')
          .find({}, { projection: { name: 1, surname: 1, nickname: 1 } })
          .toArray()
      ).map(u => [String(u._id), u]),
    );
    const text = (value: unknown) =>
      typeof value === 'string' ? value.trim() : '';

    const report = {
      applied: apply,
      players: stored.length,
      toDrop: 0,
      kept: [] as { playerId: string; nickname: string }[],
      withoutWholeName: [] as { playerId: string; number: number | null }[],
      usersWithoutWholeName: 0,
      namesakes: [] as { name: string; playerIds: string[] }[],
      playersChanged: 0,
    };
    const drop: Types.ObjectId[] = [];
    const byName = new Map<string, { name: string; playerIds: string[] }>();
    for (const player of stored) {
      const playerId = String(player._id);
      const person = people.get(String(player.user));
      const nickname = text(player.nickname);
      if ('nickname' in player) {
        const lost =
          nickname &&
          !nickname.startsWith('Former player') &&
          !text(person?.nickname);
        if (lost) report.kept.push({ playerId, nickname });
        else drop.push(player._id as Types.ObjectId);
      }
      const name = text(person?.name);
      const surname = text(person?.surname);
      if (!name || !surname) {
        report.withoutWholeName.push({
          playerId,
          number: (player.number as number | undefined) ?? null,
        });
        continue;
      }
      const whole = `${name} ${surname}`;
      const same = byName.get(whole.toLocaleLowerCase()) ?? {
        name: whole,
        playerIds: [],
      };
      same.playerIds.push(playerId);
      byName.set(whole.toLocaleLowerCase(), same);
    }
    report.toDrop = drop.length;
    report.namesakes = [...byName.values()].filter(n => n.playerIds.length > 1);
    report.usersWithoutWholeName = [...people.values()].filter(
      u => !text(u.name) || !text(u.surname),
    ).length;

    if (apply && drop.length) {
      report.playersChanged = (
        await players.updateMany(
          { _id: { $in: drop } },
          { $unset: { nickname: '' } },
        )
      ).modifiedCount;
      this.logger.info('Player nicknames dropped', {
        players: report.playersChanged,
        kept: report.kept.length,
      });
    }
    return report;
  }

  /**
   * S10.97: BMW is yellow, HONDA red. The old colour `WHITE` becomes `YELLOW` in
   * `teams` and in the copies of the teams in `games`. Idempotent; dry run unless `apply`.
   */
  async teamColors({ apply }: { apply: boolean }) {
    const teams = this.gameModel.db.collection('teams');
    const games = this.gameModel.collection;
    const white = { color: 'WHITE' };
    const inGames = { 'teams.color': 'WHITE' };
    const report = {
      applied: apply,
      teams: await teams.countDocuments(white),
      games: await games.countDocuments(inGames),
      teamsChanged: 0,
      gamesChanged: 0,
    };
    if (apply) {
      report.teamsChanged = (
        await teams.updateMany(white, { $set: { color: 'YELLOW' } })
      ).modifiedCount;
      report.gamesChanged = (
        await games.updateMany(
          inGames,
          { $set: { 'teams.$[team].color': 'YELLOW' } },
          { arrayFilters: [{ 'team.color': 'WHITE' }] },
        )
      ).modifiedCount;
      this.logger.info('Team colours set', report);
    }
    return report;
  }

  /**
   * S8.24: every role of `ROLE_RANK` has its document in `roles`; a missing one
   * made a given role disappear (prod had no MODERATOR). The present documents
   * and their ids stay. Idempotent; dry run unless `apply`.
   */
  async ensureRoles({ apply }: { apply: boolean }) {
    const roles = this.userModel.db.collection('roles');
    const present = new Set(
      (await roles.find({}, { projection: { name: 1 } }).toArray()).map(
        r => r.name as string,
      ),
    );
    const missing = (Object.keys(ROLE_RANK) as RankedRole[])
      .sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])
      .filter(name => !present.has(name));

    const created: string[] = [];
    if (apply) {
      for (const name of missing) {
        const res = await roles.updateOne(
          { name },
          { $setOnInsert: { name, description: ROLE_DESCRIPTIONS[name] } },
          { upsert: true },
        );
        if (res.upsertedCount) created.push(name);
      }
      if (created.length) this.logger.info('Roles created', { created });
    }
    return { applied: apply, missing, created };
  }

  /**
   * S8.25, ADR 0030: the Editor takes over what moderators did, so every person whose
   * highest role is MODERATOR becomes EDITOR (one role per person). Their sessions end:
   * the roles live in the tokens. Creates the EDITOR document if `ensure-roles` has not.
   * Idempotent; dry run unless `apply`.
   */
  async promoteModeratorsToEditor({ apply }: { apply: boolean }) {
    const roles = this.userModel.db.collection('roles');
    const byName = new Map(
      (await roles.find({}, { projection: { name: 1 } }).toArray()).map(r => [
        r.name as string,
        r._id,
      ]),
    );
    const moderatorId = byName.get('MODERATOR');
    if (!moderatorId) return { applied: apply, people: [], promoted: 0 };

    const above = ['ADMIN', 'EDITOR']
      .map(name => byName.get(name))
      .filter(Boolean);
    const filter = { roles: { $eq: moderatorId, $nin: above } };
    const found = await this.userModel.collection
      .find(filter, { projection: { name: 1, surname: 1 } })
      .toArray();
    const people = found.map(u => ({
      id: String(u._id),
      name: [u.name, u.surname].filter(Boolean).join(' '),
    }));

    let promoted = 0;
    if (apply && found.length) {
      const editorId =
        byName.get('EDITOR') ??
        (
          await roles.findOneAndUpdate(
            { name: 'EDITOR' },
            {
              $setOnInsert: {
                name: 'EDITOR',
                description: ROLE_DESCRIPTIONS.EDITOR,
              },
            },
            { upsert: true, returnDocument: 'after' },
          )
        )?._id;
      const ids = found.map(u => u._id);
      const res = await this.userModel.collection.updateMany(
        { _id: { $in: ids } },
        { $set: { roles: [editorId] }, $inc: { tokenVersion: 1 } },
      );
      promoted = res.modifiedCount;
      await this.userModel.db
        .collection('sessions')
        .deleteMany({ userId: { $in: people.map(p => p.id) } });
      this.logger.info('Moderators promoted to editor', { promoted });
    }
    return { applied: apply, people, promoted };
  }

  /**
   * S10.96, ADR 0030: one role per person. Who has several ranked roles keeps the
   * highest; roles out of the ladder (QA, TEST) go too. The sessions of the changed
   * people end: the roles live in the tokens. Idempotent; dry run unless `apply`.
   */
  async keepHighestRole({ apply }: { apply: boolean }) {
    const roles = this.userModel.db.collection('roles');
    const nameOf = new Map(
      (await roles.find({}, { projection: { name: 1 } }).toArray()).map(r => [
        String(r._id),
        r.name as string,
      ]),
    );
    const users = await this.userModel.collection
      .find(
        { 'roles.1': { $exists: true } },
        { projection: { name: 1, surname: 1, roles: 1 } },
      )
      .toArray();

    const people = users.map(u => {
      const ids: unknown[] = u.roles ?? [];
      const ranked = ids
        .map(id => ({ id, name: nameOf.get(String(id)) ?? '' }))
        .filter(
          (r): r is { id: unknown; name: RankedRole } => r.name in ROLE_RANK,
        )
        .sort((a, b) => ROLE_RANK[b.name] - ROLE_RANK[a.name]);
      return {
        _id: u._id,
        keep: ranked[0]?.id,
        id: String(u._id),
        name: [u.name, u.surname].filter(Boolean).join(' '),
        from: ids.map(id => nameOf.get(String(id)) ?? String(id)),
        to: ranked[0]?.name ?? '',
      };
    });

    let changed = 0;
    if (apply) {
      for (const p of people) {
        const res = await this.userModel.collection.updateOne(
          { _id: p._id },
          {
            $set: { roles: p.keep ? [p.keep] : [] },
            $inc: { tokenVersion: 1 },
          },
        );
        changed += res.modifiedCount;
      }
      if (people.length) {
        await this.userModel.db
          .collection('sessions')
          .deleteMany({ userId: { $in: people.map(p => p.id) } });
        this.logger.info('Highest roles kept', { changed });
      }
    }
    return {
      applied: apply,
      people: people.map(({ id, name, from, to }) => ({ id, name, from, to })),
      changed,
    };
  }

  /**
   * S10.87, football terms: in every row of `games.statistics` `passes` becomes `assists`,
   * `goalsByLeg` `goalsByFoot`, `goalsByAuto` `goalsByOwn`, `isTransfer` `isDual`
   * (GLOSSARY). Raw collection writes, because the model no longer knows the old names.
   * The stored metadata (`totalPasses`, `totalPlayedAsTransfer`, ...) is rebuilt by
   * `recalculateGames` after it. Idempotent; dry run unless `apply`.
   */
  async renameFootballTerms({ apply }: { apply: boolean }) {
    const games = this.gameModel.collection;
    const old = Object.keys(FOOTBALL_TERMS);
    const has = {
      $or: old.map(key => ({ [`statistics.${key}`]: { $exists: true } })),
    };
    const gamesFound = await games.countDocuments(has);
    const [{ rows = 0 } = {}] = await games
      .aggregate<{ rows: number }>([
        { $unwind: '$statistics' },
        {
          $match: {
            $or: old.map(key => ({ [`statistics.${key}`]: { $exists: true } })),
          },
        },
        { $count: 'rows' },
      ])
      .toArray();

    let gamesChanged = 0;
    if (apply && gamesFound) {
      gamesChanged = (
        await games.updateMany(has, [
          {
            $set: {
              statistics: {
                $map: {
                  input: '$statistics',
                  as: 'row',
                  in: {
                    $arrayToObject: {
                      $map: {
                        input: { $objectToArray: '$$row' },
                        as: 'field',
                        in: {
                          k: {
                            $switch: {
                              branches: old.map(key => ({
                                case: { $eq: ['$$field.k', key] },
                                then: FOOTBALL_TERMS[key],
                              })),
                              default: '$$field.k',
                            },
                          },
                          v: '$$field.v',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ])
      ).modifiedCount;
      this.logger.info('Football terms renamed', { gamesChanged });
    }

    return {
      applied: apply,
      games: gamesFound,
      statisticRows: rows,
      gamesChanged,
    };
  }

  /**
   * S3.14: recalculates the stored metadata of every game by the current rules
   * (`@sfl/domain`), then the season and career totals of the players. The
   * statuses of the games are never changed (GLOSSARY, ADR 0015). A game that
   * fails the rules is skipped with the reason. Idempotent. Games are written
   * in batches, one short transaction per batch; the players of a season are
   * fixed by the verification of S3.27 (one short transaction).
   */
  async recalculateGames({
    apply,
  }: RecalculateGamesOptions): Promise<RecalculateGamesReport> {
    const games = await this.gameModel
      .find()
      .sort({ season: 1, number: 1 })
      .lean()
      .exec();

    const skipped: SkippedGame[] = [];
    const changed: PlannedGame[] = [];

    for (const game of games) {
      // Only a note yet (S10.40): there is nothing to calculate, it is not a refused game
      if (game.status === EnumGameStatus.New && game.statistics?.length === 0)
        continue;
      const id = String(game._id);
      const skip = (reason: SkipReason, message: string) =>
        skipped.push({
          gameId: id,
          season: game.season,
          number: game.number,
          reason,
          message,
        });

      let metadata: IGameMetadata;
      try {
        if (!Array.isArray(game.statistics) || !Array.isArray(game.teams)) {
          throw new TypeError('The game has no teams or statistics');
        }
        if (
          game.status === EnumGameStatus.Published &&
          // Positions exist from S26/27 only (S10.127)
          hasPositions(game.season) &&
          game.statistics.some(stat => !stat.position)
        ) {
          skip(
            'MISSING_POSITION',
            'A published game needs a position of every player',
          );
          continue;
        }

        const input = { ...game, id };
        const gameMetadata = calculateGameMetadata(input);
        const players: IGameMetadata['players'] = {};
        for (const playerId of new Set(
          game.statistics.map(stat => String(stat.playerId)),
        )) {
          players[playerId] = calculatePlayerGameResultMetadata(playerId, {
            ...input,
            metadata: gameMetadata,
          });
        }
        metadata = {
          ...gameMetadata,
          players,
          // The snapshot of the publication is not calculated again (S10.148)
          ...(game.metadata?.forecast
            ? { forecast: game.metadata.forecast }
            : {}),
        };
      } catch (error) {
        if (error instanceof GameMetadataError) {
          skip(error.code, error.message);
        } else if (error instanceof TypeError) {
          skip('INVALID_GAME', error.message);
        } else {
          throw error;
        }
        continue;
      }

      if (isDeepStrictEqual(plain(game.metadata ?? {}), plain(metadata))) {
        continue;
      }
      changed.push({
        id,
        season: game.season,
        number: game.number,
        metadata,
      });
    }

    let written = changed;
    const failedBatches: FailedBatch[] = [];
    if (apply) {
      const result = await this.writeGames(changed);
      written = result.written;
      failedBatches.push(...result.failedBatches);
      if (changed.length && !written.length) {
        throw new InternalServerErrorException({
          statusCode: 500,
          message: 'No batch of games could be written',
          failedBatches,
        });
      }
    }

    const seasons = [...new Set(games.map(game => game.season))].sort(
      (a, b) => a - b,
    );
    const players = new Set<string>();
    const bySeason: RecalculateGamesReport['seasons'] = [];
    for (const season of seasons) {
      // A dry run has not written the games: the verification sees them as planned
      const overrides: GameOverrides | undefined = apply
        ? undefined
        : new Map(
            changed
              .filter(game => game.season === season)
              .map(game => [game.id, { metadata: game.metadata }]),
          );
      const report = await this.playerMetadata.verifySeason(
        season,
        apply,
        overrides,
      );
      report.differences.forEach(({ playerId }) => players.add(playerId));
      bySeason.push({
        seasonId: season,
        playersChanged: report.differences.length,
      });
    }

    this.logger.info('Recalculate the metadata of the games', {
      apply,
      gamesTotal: games.length,
      gamesChanged: written.length,
      skipped: skipped.length,
      failedBatches: failedBatches.length,
    });

    return {
      applied: apply,
      gamesTotal: games.length,
      gamesChanged: written.length,
      playersChanged: players.size,
      skipped,
      failedBatches,
      seasons: bySeason,
    };
  }

  /**
   * S10.148: a published game of before gets the forecast its publication would have stored.
   * One pass over the published games in the order they were played: the careers grow in memory
   * by the stored metadata of each game, so a forecast knows only the games before it. A stored
   * forecast is never written again. Run it after `recalculate-games`: a game without
   * calculated metadata is named in `skipped` and adds nothing to the careers.
   */
  async forecastBackfill({ apply }: { apply: boolean }) {
    const forms = new Map<string, CareerForms>();
    const skipped: { gameId: string; season: number; number: number }[] = [];
    const planned: { id: Types.ObjectId; forecast: GameForecast }[] = [];
    let total = 0;

    const games = this.gameModel
      .find(
        { status: EnumGameStatus.Published },
        {
          season: 1,
          number: 1,
          teams: 1,
          statistics: 1,
          events: 1,
          halfTimeAfter: 1,
          metadata: 1,
        },
      )
      .sort({ season: 1, number: 1 })
      .lean()
      .cursor();
    for await (const game of games) {
      total += 1;
      const { _id, season, number, metadata } = game;
      if (!metadata?.players || game.teams?.length !== 2) {
        skipped.push({ gameId: String(_id), season, number });
        continue;
      }
      if (!metadata.forecast) {
        planned.push({
          id: _id as unknown as Types.ObjectId,
          forecast: gameForecast(game, forms),
        });
      }
      for (const [playerId, player] of Object.entries(metadata.players)) {
        forms.set(
          playerId,
          formAfterGame(forms.get(playerId), player, metadata),
        );
      }
    }

    let gamesChanged = 0;
    if (apply && planned.length) {
      const written = await this.gameModel.collection.bulkWrite(
        planned.map(({ id, forecast }) => ({
          updateOne: {
            // Published or revoked meanwhile: the publication decides
            filter: {
              _id: id,
              status: EnumGameStatus.Published,
              'metadata.forecast': { $exists: false },
            },
            update: { $set: { 'metadata.forecast': forecast } },
          },
        })) as never,
        { ordered: false },
      );
      gamesChanged = written.modifiedCount;
      this.logger.info('Forecasts filled', { gamesChanged });
    }

    return {
      applied: apply,
      games: total,
      missing: planned.length,
      gamesChanged,
      skipped,
    };
  }

  private async writeGames(
    changed: PlannedGame[],
  ): Promise<{ written: PlannedGame[]; failedBatches: FailedBatch[] }> {
    const written: PlannedGame[] = [];
    const failedBatches: FailedBatch[] = [];
    for (let i = 0; i < changed.length; i += GAMES_PER_TRANSACTION) {
      const batch = changed.slice(i, i + GAMES_PER_TRANSACTION);
      try {
        await this.transactions.run(async session => {
          await this.gameModel.bulkWrite(
            batch.map(game => ({
              updateOne: {
                filter: { _id: game.id },
                update: { $set: { metadata: game.metadata } },
              },
            })) as never,
            { session },
          );
        });
        written.push(...batch);
      } catch (error) {
        this.logger.error('Failed to write a batch of games', { error });
        failedBatches.push({
          gameIds: batch.map(game => game.id),
          error: (error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error)
          ).slice(0, 200),
        });
      }
    }
    return { written, failedBatches };
  }

  /**
   * S8.19, ADR 0026: Google is the only way in. Every password hash goes. The
   * emails go too, but for the ones that sign in: an account linked to Google
   * keeps the address it came with, an ADMIN keeps the one set for him, so that
   * the first sign-in with Google lets him in. The other addresses were made up
   * (`@sfl.lv`) and an admin writes the real ones anew. The unique index of the
   * email becomes sparse first: users without an email must not collide. A
   * Google link of S8.13 (`googleSub`) becomes an entry of `identities`.
   *
   * Refuses to apply while no ADMIN has a way in (an email or Google). Dry run
   * unless `apply`; safe to repeat.
   */
  async dropPasswordsAndEmails({ apply }: { apply: boolean }) {
    const adminRole = await this.userModel.db
      .collection('roles')
      .findOne({ name: 'ADMIN' }, { projection: { _id: 1 } });
    const admin = adminRole ? { roles: adminRole._id } : { _id: null };
    const google = [
      { googleSub: { $exists: true } },
      { 'identities.provider': 'google' },
    ];
    const noGoogle = { $nor: google };
    const toDrop = {
      email: { $exists: true },
      ...noGoogle,
      ...(adminRole ? { roles: { $ne: adminRole._id } } : {}),
    };
    const withPassword = {
      $or: [
        { password: { $exists: true } },
        { passwordAlgorithm: { $exists: true } },
      ],
    };
    const users = this.userModel.collection;

    const [total, passwords, emails, adminsWithAccess, googleLinks] =
      await Promise.all([
        users.countDocuments(),
        users.countDocuments(withPassword),
        users.countDocuments(toDrop as never),
        users.countDocuments({
          ...admin,
          $or: [{ email: { $exists: true } }, ...google],
        } as never),
        users.countDocuments({ googleSub: { $exists: true } }),
      ]);
    const emailIndex = (await users.indexes()).find(i => i.name === 'email_1');
    const report = {
      applied: apply,
      total,
      passwords,
      emails,
      adminsWithAccess,
      googleLinks,
      sparseIndex: !!emailIndex?.sparse,
    };
    if (!apply) return report;
    if (!adminsWithAccess) {
      throw new BadRequestException(
        'No administrator has an email or a Google account: set one first, or nobody signs in',
      );
    }

    if (emailIndex && !emailIndex.sparse) await users.dropIndex('email_1');
    if (!emailIndex?.sparse) {
      await users.createIndex(
        { email: 1 },
        { name: 'email_1', unique: true, sparse: true },
      );
    }
    // The Google link of S8.13 becomes an identity; the address it came with goes with it
    const now = new Date();
    await users.updateMany({ googleSub: { $type: 'string' } }, [
      {
        $set: {
          identities: {
            $concatArrays: [
              { $ifNull: ['$identities', []] },
              [
                {
                  provider: 'google',
                  sub: '$googleSub',
                  email: { $toLower: '$email' },
                  linkedAt: now,
                },
              ],
            ],
          },
        },
      },
      { $unset: 'googleSub' },
    ]);
    if ((await users.indexes()).some(i => i.name === 'googleSub_1')) {
      await users.dropIndex('googleSub_1');
    }
    // Sessions opened with a password end: the person signs in with Google now
    await users.updateMany({ ...withPassword, ...noGoogle } as never, {
      $inc: { tokenVersion: 1 },
    });
    await users.updateMany(withPassword as never, {
      $unset: { password: '', passwordAlgorithm: '' },
    });
    await users.updateMany(toDrop as never, { $unset: { email: '' } });
    // Google sends the address in the case the person typed: stored in lower case
    await users.updateMany({ email: { $type: 'string' } }, [
      { $set: { email: { $toLower: '$email' } } },
    ]);
    this.logger.info('Passwords and emails dropped', {
      passwords,
      emails,
      googleLinks,
    });

    return { ...report, sparseIndex: true };
  }
}
