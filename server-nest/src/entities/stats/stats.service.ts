import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  colorRecords,
  comparePlayers,
  compareRounds,
  leagueActivity,
  mainRoles,
  mainSides,
  parseRound,
  playerPairs,
  playerSeasonGames,
  rangePlayersMetadata,
  seasonDrafts,
  startingRoles,
  styleOfPlay,
  withinRange,
  type ActivityGame,
  type CompareGameInput,
  type ProfileGameInput,
  type RangeGameInput,
  type RatingSystemKey,
  type Round,
} from '@sfl/domain';
import type {
  PlayerProfileDTO,
  PlayersCompareDTO,
  PlayerSeasonGamesDTO,
  SeasonDrafts,
  StatsRangeQuery,
} from '@sfl/schemas';
import { Model, Types } from 'mongoose';
import { EnumGameStatus, Game, type IGame } from '../games/game.schema';
import { LEAGUE_GAMES } from '../games/league-games';
import { Player } from '../players/players.schema';
import { PublishedGamesCache } from '../statistics';
import { playerNames } from '../players/utils/player-names';
import { presentPlayer } from '../players/utils/present-player';

const roundText = ({ season, number }: Round) => `${season}-${number}`;

const FIRST_ROUND: Round = { season: 0, number: 0 };
const LAST_ROUND: Round = { season: 9999, number: 99 };

/** A game before S26/27 stores `positional: null` for every player (S10.127). */
const hasPositional = (g: RangeGameInput) =>
  Object.values(g.metadata.players ?? {}).some(p => p.positional !== null);

/** How many periods are kept: a visitor may ask for any pair of rounds. */
const MAX_PERIODS = 50;

type LeagueGame = ProfileGameInput & CompareGameInput;

interface Period {
  games: LeagueGame[];
  byPlayer: ReturnType<typeof rangePlayersMetadata>;
  previous: Round | null;
  byPrevious: ReturnType<typeof rangePlayersMetadata>;
  roles: ReturnType<typeof mainRoles>;
  sides: ReturnType<typeof mainSides>;
  positionalGames: number;
}

/** The games of the league and what is calculated from them. No person: names are read anew. */
interface League {
  games: LeagueGame[];
  draftIds: Set<string>;
  rounds: { season: number; number: number; date: string; draft?: boolean }[];
  activity: ActivityGame[];
  periods: Map<string, Period>;
}

/** The statistics of a period: the published games from round to round (S10.30), drafts for the staff. */
@Injectable()
export class StatsService {
  constructor(
    @InjectModel(Game.name) private readonly games: Model<IGame>,
    @InjectModel(Player.name) private readonly players: Model<Player>,
    private readonly publishedGames: PublishedGamesCache,
  ) {}

  /** `drafts`: the staff asked for a preview with the drafts (never stored, never the ranking). */
  async range(query: StatsRangeQuery, drafts = false, signedIn = false) {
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

    const league = drafts
      ? await this.readLeague(statuses)
      : await this.publishedGames.get(() => this.readLeague(statuses));
    const {
      games,
      byPlayer,
      previous,
      byPrevious,
      roles,
      sides,
      positionalGames,
    } = this.period(league, from ?? FIRST_ROUND, to ?? LAST_ROUND);
    // A preview with the drafts counts them in the activity too: else, with every game a
    // draft, «Active only» hides everyone
    const { active } = leagueActivity(league.activity, new Date());
    const ids = Object.keys(byPlayer).map(id => new Types.ObjectId(id));
    const players = ids.length
      ? await this.players
          .find({ _id: { $in: ids } })
          .select('-metadata')
          .populate('user')
          .exec()
      : [];

    const names = await playerNames(this.players);

    return {
      from: from ? roundText(from) : games[0] ? roundText(games[0]) : null,
      to: to ? roundText(to) : games.at(-1) ? roundText(games.at(-1)!) : null,
      previous: previous ? roundText(previous) : null,
      games: games.length,
      drafts: games.filter(g => league.draftIds.has(String(g.id))).length,
      rounds: league.rounds,
      positionalGames,
      players: players.map(player => {
        const id = String(player._id);
        const json = presentPlayer(
          player,
          names.get(id),
          signedIn ? 'user' : 'guest',
        );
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

  /** The points of each published game of a player in a season (S10.163). */
  async playerSeason(
    playerId: string,
    season: number,
  ): Promise<PlayerSeasonGamesDTO> {
    const { games } = await this.publishedGames.get(() =>
      this.readLeague([EnumGameStatus.Published]),
    );
    return {
      season,
      lastNumber: games.findLast(g => g.season === season)?.number ?? 0,
      games: playerSeasonGames(games, playerId, season),
    };
  }

  /** How a player plays in a season or, without one, in the career (S10.58). */
  async playerProfile(
    playerId: string,
    season: number | null,
  ): Promise<PlayerProfileDTO> {
    const league = await this.publishedGames.get(() =>
      this.readLeague([EnumGameStatus.Published]),
    );
    const { whole, positional } = this.bySystem(league, season);
    const profile = (period: Period, system: RatingSystemKey) => ({
      style: styleOfPlay(
        period.byPlayer,
        period.games.length,
        playerId,
        system,
      ),
      ...playerPairs(period.games, playerId, system),
      colors: colorRecords(period.games, playerId, system),
    });
    return {
      positions: startingRoles(whole.games, playerId),
      ancient: profile(whole, 'ancient'),
      positional: positional ? profile(positional, 'positional') : null,
    };
  }

  /** The results of the drafts in the published games of every season (S10.193). */
  async seasons(): Promise<SeasonDrafts[]> {
    const { games } = await this.publishedGames.get(() =>
      this.readLeague([EnumGameStatus.Published]),
    );
    return seasonDrafts(games);
  }

  /** Two players in the same games of a season or, without one, of the career (S10.59). */
  async compare(
    pair: readonly [string, string],
    season: number | null,
  ): Promise<PlayersCompareDTO> {
    const league = await this.publishedGames.get(() =>
      this.readLeague([EnumGameStatus.Published]),
    );
    const { whole, positional } = this.bySystem(league, season);
    const comparison = (
      { games, byPlayer }: Period,
      system: RatingSystemKey,
    ) => {
      const style = (id: string) =>
        styleOfPlay(byPlayer, games.length, id, system);
      return {
        style: { a: style(pair[0]), b: style(pair[1]) },
        ...comparePlayers(games, pair, system),
      };
    };
    return {
      ancient: comparison(whole, 'ancient'),
      positional: positional ? comparison(positional, 'positional') : null,
    };
  }

  /** A season or the career, and the part of it the positional system counts. */
  private bySystem(league: League, season: number | null) {
    const from = season ? { season, number: 0 } : FIRST_ROUND;
    const to = season ? { season, number: 99 } : LAST_ROUND;
    const whole = this.period(league, from, to);
    // The positional system starts with S26/27: a career before it is not a part of it (S10.127)
    const first = whole.games.find(hasPositional);
    return {
      whole,
      positional: first ? this.period(league, first, to) : null,
    };
  }

  /** The games with these statuses, read once for every period of the league (S13.8). */
  private async readLeague(statuses: EnumGameStatus[]): Promise<League> {
    const found = await this.games
      .find({ ...LEAGUE_GAMES, status: { $in: statuses }, deletedAt: null })
      .select('season number playedAt status metadata teams.color')
      .lean()
      .exec();
    found.sort(compareRounds);
    // A draft that could not be calculated has no metadata: it is left out
    const counted = found.filter(
      g => g.status === EnumGameStatus.Published || g.metadata?.players,
    );
    return {
      games: counted.map(g => ({
        id: String(g._id),
        season: g.season,
        number: g.number,
        playedAt: new Date(g.playedAt).toISOString(),
        metadata: g.metadata as RangeGameInput['metadata'],
        // The first team of the game is the one of the first draft (GLOSSARY «Драфт»)
        colors: [g.teams?.[0]?.color ?? null, g.teams?.[1]?.color ?? null],
      })),
      draftIds: new Set(
        counted
          .filter(g => g.status !== EnumGameStatus.Published)
          .map(g => String(g._id)),
      ),
      // Every game of the league, oldest first: the pickers of the period
      rounds: found.map(g => ({
        season: g.season,
        number: g.number,
        date: new Date(g.playedAt).toISOString(),
        ...(g.status !== EnumGameStatus.Published ? { draft: true } : {}),
      })),
      // Who played lately, by the same rule as the wizard (GLOSSARY «Активный игрок»)
      activity: found.map(g => ({
        playedAt: new Date(g.playedAt),
        playerIds: Object.keys(g.metadata?.players ?? {}),
        captainIds: [
          g.metadata?.captainFirstDraft,
          g.metadata?.captainSecondDraft,
        ].filter((id): id is string => Boolean(id)),
      })),
      periods: new Map(),
    };
  }

  /** The sums of a period; kept with the league, so they go away together. */
  private period(league: League, from: Round, to: Round): Period {
    const games = league.games.filter(g => withinRange(g, from, to));
    // By the games and not by the words of the query: many queries, one period
    const key = `${games[0]?.id}-${games.at(-1)?.id}`;
    const kept = league.periods.get(key);
    if (kept) {
      // The last used goes to the end, the first one is dropped
      league.periods.delete(key);
      league.periods.set(key, kept);
      return kept;
    }

    // The table before the last game of the period: the trend of the place
    const before = games.slice(0, -1);
    const roles = mainRoles(games);
    const period: Period = {
      games,
      byPlayer: rangePlayersMetadata(games),
      previous: before.at(-1) ?? null,
      byPrevious: before.length ? rangePlayersMetadata(before) : {},
      roles,
      sides: mainSides(games, roles),
      positionalGames: games.filter(hasPositional).length,
    };
    league.periods.set(key, period);
    if (league.periods.size > MAX_PERIODS) {
      league.periods.delete(league.periods.keys().next().value!);
    }
    return period;
  }
}
