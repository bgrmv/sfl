import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  compareRounds,
  leagueActivity,
  mainRoles,
  mainSides,
  monthsBefore,
  ACTIVITY_MONTHS,
  parseRound,
  rangePlayersMetadata,
  withinRange,
  type RangeGameInput,
  type Round,
} from '@sfl/domain';
import type { StatsRangeQuery } from '@sfl/schemas';
import { Model, Types } from 'mongoose';
import { EnumGameStatus, Game, type IGame } from '../games/game.schema';
import { Player } from '../players/players.schema';
import { presentPlayer } from '../players/utils/present-player';

const roundText = ({ season, number }: Round) => `${season}-${number}`;

/** The statistics of a period: the published games from round to round (S10.30), drafts for the staff. */
@Injectable()
export class StatsService {
  constructor(
    @InjectModel(Game.name) private readonly games: Model<IGame>,
    @InjectModel(Player.name) private readonly players: Model<Player>,
  ) {}

  /** `drafts`: the staff asked for a preview with the drafts (never stored, never the ranking). */
  async range(query: StatsRangeQuery, drafts = false) {
    const statuses = drafts
      ? [EnumGameStatus.Published, EnumGameStatus.Review, EnumGameStatus.Draft]
      : [EnumGameStatus.Published];
    const from = query.from ? parseRound(query.from) : null;
    const to = query.to ? parseRound(query.to) : null;
    if ((query.from && !from) || (query.to && !to))
      throw new BadRequestException(
        'A round is the season and the week: 2027-4',
      );
    if (from && to && compareRounds(from, to) > 0)
      throw new BadRequestException('The period ends before it starts');

    const seasons = {
      ...(from ? { $gte: from.season } : {}),
      ...(to ? { $lte: to.season } : {}),
    };
    const found = await this.games
      .find({
        status: { $in: statuses },
        deletedAt: null,
        ...(from || to ? { season: seasons } : {}),
      })
      .select('season number status metadata')
      .lean()
      .exec();
    const first = { season: 0, number: 0 };
    const last = { season: 9999, number: 99 };
    // A draft that could not be calculated has no metadata: it is left out
    const counted = found.filter(
      g => g.status === EnumGameStatus.Published || g.metadata?.players,
    );
    const draftIds = new Set(
      counted
        .filter(g => g.status !== EnumGameStatus.Published)
        .map(g => String(g._id)),
    );
    const games: RangeGameInput[] = counted
      .map(g => ({
        id: String(g._id),
        season: g.season,
        number: g.number,
        metadata: g.metadata as RangeGameInput['metadata'],
      }))
      .filter(g => withinRange(g, from ?? first, to ?? last))
      .sort(compareRounds);

    const byPlayer = rangePlayersMetadata(games);
    // The table before the last game of the period: the trend of the place
    const before = games.slice(0, -1);
    const byPrevious = before.length ? rangePlayersMetadata(before) : {};
    const roles = mainRoles(games);
    const sides = mainSides(games, roles);
    // A preview with the drafts counts them in the activity too: else, with every game a
    // draft, «Active only» hides everyone
    const { active } = await this.activity(statuses);
    const ids = Object.keys(byPlayer).map(id => new Types.ObjectId(id));
    const players = ids.length
      ? await this.players
          .find({ _id: { $in: ids } })
          .select('-metadata')
          .populate('user')
          .exec()
      : [];

    return {
      from: from ? roundText(from) : games[0] ? roundText(games[0]) : null,
      to: to ? roundText(to) : games.at(-1) ? roundText(games.at(-1)!) : null,
      previous: before.length ? roundText(before.at(-1)!) : null,
      games: games.length,
      drafts: games.filter(g => draftIds.has(String(g.id))).length,
      rounds: await this.rounds(statuses),
      // A game before S26/27 stores `positional: null` for every player (S10.127)
      positionalGames: games.filter(g =>
        Object.values(g.metadata.players ?? {}).some(
          p => p.positional !== null,
        ),
      ).length,
      players: players.map(player => {
        const json = presentPlayer(player, false);
        const id = String(player._id);
        return {
          ...json,
          active: active.has(id),
          mainRole: roles[id] ?? null,
          mainSide: sides[id] ?? null,
          metadata: {
            byRange: byPlayer[id],
            byPrevious: byPrevious[id] ?? null,
          },
        };
      }),
    };
  }

  /** Every counted game of the league, oldest first: the pickers of the period. */
  private async rounds(statuses: EnumGameStatus[]) {
    const all = await this.games
      .find({ status: { $in: statuses }, deletedAt: null })
      .select('season number playedAt status')
      .sort({ season: 1, number: 1 })
      .lean()
      .exec();
    return all.map(g => ({
      season: g.season,
      number: g.number,
      date: new Date(g.playedAt).toISOString(),
      ...(g.status !== EnumGameStatus.Published ? { draft: true } : {}),
    }));
  }

  /** Who played lately, by the same rule as the wizard (GLOSSARY «Активный игрок»). */
  private async activity(statuses: EnumGameStatus[]) {
    const today = new Date();
    const recent = await this.games
      .find({
        status: { $in: statuses },
        deletedAt: null,
        playedAt: { $gte: monthsBefore(today, ACTIVITY_MONTHS) },
      })
      .select(
        'playedAt metadata.players metadata.captainFirstDraft metadata.captainSecondDraft',
      )
      .lean()
      .exec();
    return leagueActivity(
      recent.map(g => ({
        playedAt: new Date(g.playedAt),
        playerIds: Object.keys(g.metadata?.players ?? {}),
        captainIds: [
          g.metadata?.captainFirstDraft,
          g.metadata?.captainSecondDraft,
        ].filter((id): id is string => Boolean(id)),
      })),
      today,
    );
  }
}
