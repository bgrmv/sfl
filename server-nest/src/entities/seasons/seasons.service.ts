import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  closingTasks,
  lastEndedSeason,
  seasonEnded,
  seasonLabel,
  seasonOf,
  seasonResults,
  tournamentGames,
  tournamentResult,
  unfinishedGames,
  weeksInSeason,
  workingSeason,
  type SeasonResults,
} from '@sfl/domain';
import {
  SEASON_CLOSE_TASK_KEYS,
  type SeasonCloseTaskKey,
  type SeasonClosing,
  type SeasonClosingOverview,
} from '@sfl/schemas';
import { ClientSession, Model, Types } from 'mongoose';

import { EnumGameStatus, Game, IGame } from '../games/game.schema';
import { LEAGUE_GAMES } from '../games/league-games';
import { Player } from '../players/players.schema';
import { PlayerMetadataService, TransactionService } from '../statistics';
import { IUser, User } from '../users/users.schema';
import {
  SEASON_CLOSING,
  SeasonClosingDoc,
  type StoredClosingRecord,
} from './season-closing.schema';

const hash = (parts: string[]) =>
  createHash('sha1').update(parts.join(';')).digest('hex');

const idText = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

const byKey = (
  records: readonly StoredClosingRecord[] = [],
): Partial<Record<SeasonCloseTaskKey, StoredClosingRecord>> =>
  Object.fromEntries(records.map(r => [r.key, r]));

/** The closing of a season (S10.140): the rules are in `@sfl/domain`, here the data. */
@Injectable()
export class SeasonsService {
  constructor(
    @InjectModel(SEASON_CLOSING)
    private readonly model: Model<SeasonClosingDoc>,
    @InjectModel(Game.name) private readonly games: Model<IGame>,
    @InjectModel(Player.name) private readonly players: Model<Player>,
    @InjectModel(User.name) private readonly users: Model<IUser>,
    private readonly metadata: PlayerMetadataService,
    private readonly transactions: TransactionService,
  ) {}

  /** The season the staff works in, and the one that is over and not closed. */
  async overview(today = new Date()): Promise<SeasonClosingOverview> {
    const current = seasonOf(today);
    const [last, started] = await Promise.all([
      this.games
        .find(
          {
            ...LEAGUE_GAMES,
            season: current,
            number: weeksInSeason(current),
            deletedAt: null,
          },
          { number: 1, status: 1 },
        )
        .lean()
        .exec(),
      this.model
        .find(
          { records: { $elemMatch: { key: 'next-season', skipped: false } } },
          { _id: 1 },
        )
        .lean()
        .exec(),
    ]);
    const ended = lastEndedSeason(last, today);
    const closed = await this.model
      .exists({ _id: ended, closedAt: { $ne: null } })
      .exec();
    return {
      working: workingSeason(
        started.map(s => s._id),
        today,
      ),
      pending: closed ? null : ended,
    };
  }

  /** What the rules need to know of a season, in one read of its games. */
  private async factsOf(
    season: number,
    today: Date,
    session: ClientSession | null = null,
  ) {
    // One after another: a session takes one operation at a time
    const found = await this.games
      .find(
        { ...LEAGUE_GAMES, season, deletedAt: null },
        {
          number: 1,
          status: 1,
          version: 1,
          updatedAt: 1,
          'statistics.teamId': 1,
          'metadata.captainFirstDraft': 1,
          'metadata.captainSecondDraft': 1,
          'metadata.scoreFirstDraft': 1,
          'metadata.scoreSecondDraft': 1,
        },
      )
      .sort({ number: 1 })
      .session(session)
      .lean()
      .exec();
    const entrants = await this.players
      .find({ tournamentSeasons: season }, { _id: 1 })
      .sort({ _id: 1 })
      .session(session)
      .lean()
      .exec();
    const stored = await this.model
      .findById(season)
      .session(session)
      .lean()
      .exec();
    const games = found.map(g => ({
      number: g.number,
      status: String(g.status),
      captains: !!(
        g.metadata?.captainFirstDraft && g.metadata.captainSecondDraft
      ),
      score:
        typeof g.metadata?.scoreFirstDraft === 'number' &&
        typeof g.metadata.scoreSecondDraft === 'number',
      squads: new Set((g.statistics ?? []).map(s => String(s.teamId))).size > 1,
    }));
    const duels = tournamentGames(
      found.map(g => ({
        number: g.number,
        status: String(g.status),
        metadata: g.metadata
          ? {
              captainFirstDraft: idText(g.metadata.captainFirstDraft),
              captainSecondDraft: idText(g.metadata.captainSecondDraft),
              scoreFirstDraft: g.metadata.scoreFirstDraft,
              scoreSecondDraft: g.metadata.scoreSecondDraft,
            }
          : null,
      })),
    );
    const entrantIds = entrants.map(p => String(p._id));
    const played = found
      .filter(g => g.status === EnumGameStatus.Published)
      .map(g => {
        const at = (g as { updatedAt?: Date }).updatedAt;
        return `${String(g._id)}:${g.version ?? 1}:${at ? at.toISOString() : ''}`;
      });
    const stamps = {
      tournament: hash([...played, 'entrants', ...[...entrantIds].sort()]),
      statistics: hash(played),
    };
    const unfinished = unfinishedGames(season, games, today);
    return {
      stored,
      duels,
      entrantIds,
      stamps,
      unfinished,
      ended: seasonEnded(season, games, today),
      tasks: closingTasks({
        season,
        today,
        unfinished: unfinished.length,
        stamps,
        records: byKey(stored?.records),
      }),
    };
  }

  /** The names are made for the answer: a renamed person is shown by the new name. */
  private async namesOf(ids: (string | null | undefined)[]) {
    const known = [...new Set(ids)].flatMap(id =>
      id && Types.UUID.isValid(id) ? [new Types.UUID(id)] : [],
    );
    const people = await this.users
      .find({ _id: { $in: known } })
      .select('name')
      .lean()
      .exec();
    const names = new Map(people.map(p => [String(p._id), p.name]));
    return (id: string) => names.get(id) || 'Someone';
  }

  async closing(season: number, today = new Date()): Promise<SeasonClosing> {
    const { stored, ended, tasks, unfinished } = await this.factsOf(
      season,
      today,
    );
    const records = byKey(stored?.records);
    const log = stored?.log ?? [];
    const nameOf = await this.namesOf([
      stored?.closedBy,
      ...Object.values(records).map(r => r.by),
      ...log.map(l => l.by),
    ]);
    return {
      season,
      ended,
      closed: stored?.closedAt
        ? {
            at: stored.closedAt.toISOString(),
            by: nameOf(stored.closedBy ?? ''),
          }
        : null,
      tasks: tasks.map(task => {
        const record = records[task.key];
        return {
          ...task,
          by: record ? nameOf(record.by) : null,
          at: record ? new Date(record.at).toISOString() : null,
          reason: record?.reason ?? null,
        };
      }),
      unfinished,
      tournament: stored?.tournament ?? null,
      statistics: stored?.statistics ?? null,
      log: log.map(l => ({
        action: l.action,
        by: nameOf(l.by),
        at: l.at.toISOString(),
        reason: l.reason ?? null,
      })),
    };
  }

  private taskKey(key: string): SeasonCloseTaskKey {
    const known = SEASON_CLOSE_TASK_KEYS.find(k => k === key);
    if (!known) throw new NotFoundException('There is no such task');
    return known;
  }

  /** The tasks are done in a season that is over and not closed yet. */
  private assertInWork(
    season: number,
    facts: { ended: unknown; stored: SeasonClosingDoc | null },
  ) {
    if (!facts.ended) {
      throw new ConflictException(`Season ${seasonLabel(season)} is not over`);
    }
    if (facts.stored?.closedAt) throw this.closedAlready(season);
  }

  private closedAlready(season: number) {
    return new ConflictException(
      `Season ${seasonLabel(season)} is closed: open it again to change it`,
    );
  }

  /**
   * Puts the record of a task in the place of the one before (`null`: only takes it away). In a
   * transaction: two tasks done at once both stay, and a season closed meanwhile is not written.
   */
  private async write(
    season: number,
    key: SeasonCloseTaskKey,
    record: Omit<StoredClosingRecord, 'key' | 'at'> | null,
    results: Partial<Pick<SeasonClosingDoc, 'tournament' | 'statistics'>> = {},
  ) {
    await this.transactions.run(async session => {
      const stored = await this.model
        .findById(season)
        .session(session)
        .lean()
        .exec();
      if (stored?.closedAt) throw this.closedAlready(season);
      const records = (stored?.records ?? []).filter(r => r.key !== key);
      if (record) records.push({ ...record, key, at: new Date() });
      await this.model
        .updateOne(
          { _id: season },
          { $set: { ...results, records } },
          { session, upsert: true },
        )
        .exec();
    });
  }

  /** Does the task; again is fine, the new result takes the place of the old one. */
  async run(
    season: number,
    name: string,
    accountId: string,
    today = new Date(),
  ): Promise<SeasonClosing> {
    const key = this.taskKey(name);
    if (key === 'games') {
      throw new BadRequestException('The games are checked by themselves');
    }
    // The stamp is read before the work: a game saved meanwhile makes the result old
    const facts = await this.factsOf(season, today);
    this.assertInWork(season, facts);
    const results =
      key === 'tournament'
        ? { tournament: tournamentResult(facts.duels, facts.entrantIds) }
        : key === 'statistics'
          ? { statistics: await this.resultsOf(season) }
          : {};
    await this.write(
      season,
      key,
      {
        skipped: false,
        stamp: key in facts.stamps ? facts.stamps[key] : null,
        by: accountId,
      },
      results,
    );
    return this.closing(season, today);
  }

  /** The statistics of the season checked against its games, repaired, then taken as the results. */
  private async resultsOf(season: number): Promise<SeasonResults> {
    await this.metadata.verifySeason(season, true);
    const at = `metadata.bySeason.${season}`;
    const players = await this.players
      .find(
        { [`${at}.totalGames`]: { $gt: 0 } },
        Object.fromEntries(
          [
            'totalGames',
            'totalGoals',
            'totalMvp',
            'ancientRatingSystem.totalPoints',
            'positionalRatingSystem.totalPoints',
          ].map(field => [`${at}.${field}`, 1]),
        ),
      )
      .lean()
      .exec();
    return seasonResults(
      players.map(p => {
        const own = p.metadata.bySeason[season];
        return {
          playerId: String(p._id),
          games: own.totalGames,
          goals: own.totalGoals ?? 0,
          ancient: own.ancientRatingSystem?.totalPoints ?? 0,
          positional: own.positionalRatingSystem?.totalPoints ?? null,
          mvp: own.totalMvp ?? 0,
        };
      }),
    );
  }

  /** The task is not needed this time, with a reason. A result made before stays. */
  async skip(
    season: number,
    name: string,
    accountId: string,
    reason: string,
    today = new Date(),
  ): Promise<SeasonClosing> {
    const key = this.taskKey(name);
    this.assertInWork(season, await this.factsOf(season, today));
    await this.write(season, key, { skipped: true, reason, by: accountId });
    return this.closing(season, today);
  }

  /** The task is needed after all: the mark goes, a task that was run stays. */
  async unskip(
    season: number,
    name: string,
    today = new Date(),
  ): Promise<SeasonClosing> {
    const key = this.taskKey(name);
    const facts = await this.factsOf(season, today);
    this.assertInWork(season, facts);
    if (byKey(facts.stored?.records)[key]?.skipped) {
      await this.write(season, key, null);
    }
    return this.closing(season, today);
  }

  /**
   * Closes the season when no task is open. Read and written in one transaction: a game saved at
   * the same moment touches the same record (`SeasonLockService`), so one of the two runs again.
   */
  async close(
    season: number,
    accountId: string,
    today = new Date(),
  ): Promise<SeasonClosing> {
    await this.transactions.run(async session => {
      const facts = await this.factsOf(season, today, session);
      this.assertInWork(season, facts);
      const open = facts.tasks.filter(task => task.state === 'open');
      if (open.length) {
        throw new ConflictException(
          `Finish the list first: ${open.map(task => task.title).join(', ')}`,
        );
      }
      const at = new Date();
      await this.model
        .updateOne(
          { _id: season },
          {
            $set: { closedAt: at, closedBy: accountId },
            $push: { log: { action: 'closed', by: accountId, at } },
          },
          { session, upsert: true },
        )
        .exec();
    });
    return this.closing(season, today);
  }

  /** The season takes changes again; the results stay until their tasks are run anew. */
  async reopen(
    season: number,
    accountId: string,
    reason: string,
    today = new Date(),
  ): Promise<SeasonClosing> {
    const done = await this.model
      .updateOne(
        { _id: season, closedAt: { $ne: null } },
        {
          $set: { closedAt: null, closedBy: null },
          $push: {
            log: { action: 'reopened', by: accountId, at: new Date(), reason },
          },
        },
      )
      .exec();
    if (!done.matchedCount) {
      throw new ConflictException(
        `Season ${seasonLabel(season)} is not closed`,
      );
    }
    return this.closing(season, today);
  }
}
