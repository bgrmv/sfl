import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  calculateGameMetadata,
  calculatePlayerGameResultMetadata,
  GameMetadataError,
} from '@sfl/domain';
import mongoose, { Model } from 'mongoose';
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
import { hashPassword } from 'src/shared/utils/password';
import {
  GameOverrides,
  PlayerMetadataService,
  TransactionService,
} from '../statistics';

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
        metadata = { ...gameMetadata, players };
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

  async convertPlayerUserToUUID(): Promise<Player[]> {
    const cursor = this.playerModel.find().cursor();

    await cursor.eachAsync(async doc => {
      doc.user = new mongoose.Types.UUID(doc.user.toString());
      return await doc.save();
    });

    return await this.playerModel.find().exec();
  }

  /**
   * S8.7, ADR 0020: 12 months after the release the hashes still in SHA-512 belong to
   * accounts that never signed in, so each gets a random argon2id password nobody knows
   * and its sessions end. The account and the player stay; a new link from an admin
   * (S10.48) gives access back. Dry run unless `apply`.
   */
  async revokeLegacyPasswords({ apply }: { apply: boolean }) {
    const legacy = { password: { $not: /^\$argon2id\$/ } };
    const [total, legacyCount] = await Promise.all([
      this.userModel.countDocuments().exec(),
      this.userModel.countDocuments(legacy).exec(),
    ]);

    let revoked = 0;
    if (apply) {
      for await (const user of this.userModel.find(legacy).select('_id')) {
        const res = await this.userModel
          .updateOne(
            { _id: user._id, ...legacy },
            {
              $set: {
                password: await hashPassword(randomUUID()),
                passwordAlgorithm: 'argon2id',
              },
              $inc: { tokenVersion: 1 },
            },
          )
          .exec();
        revoked += res.modifiedCount;
      }
      this.logger.info('Legacy password hashes revoked', { revoked });
    }

    return { applied: apply, total, legacy: legacyCount, revoked };
  }
}
