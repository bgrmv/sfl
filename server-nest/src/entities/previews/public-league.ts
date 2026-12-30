import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { EnumGameStatus, Game, IGame } from '../games/game.schema';
import { LEAGUE_GAMES } from '../games/league-games';
import { Player } from '../players/players.schema';
import { playerNames } from '../players/utils/player-names';

/** How long an edit of a game or a name may stay unseen in a new preview. */
const TTL_MS = 60_000;
/** A game published a moment ago: its link must not be answered from an older copy. */
const MISS_TTL_MS = 5_000;

export interface PublicTeam {
  /** The shown name of the captain; none: the team goes by its colour. */
  captain?: string;
  /** As the site calls it: "Team Ivan Petrov" or "Yellow". */
  name: string;
  score: number;
}
export interface PublicGame {
  season: number;
  number: number;
  /** `2026-11-14`. */
  day: string;
  changedAt: string;
  teams: [PublicTeam, PublicTeam];
  mvp: string[];
}
export interface PublicPlayer {
  id: string;
  name: string;
  number?: number;
  position?: string;
  games: number;
  goals: number;
  assists: number;
  mvp: number;
}
export interface LeagueCopy {
  games: Map<string, PublicGame>;
  players: Map<string, PublicPlayer>;
}

export const gameKey = (season: number, number: number) =>
  `${season}/${number}`;

const COLORS: Record<string, string> = {
  YELLOW: 'Yellow',
  WHITE: 'Yellow',
  RED: 'Red',
};

/**
 * What a guest may read of the games and the players, for the previews of links (S10.78): only
 * published games and the names as the site shows them. One small copy in memory, because a bot
 * that walks over the whole site must not read the database for every page.
 */
@Injectable()
export class PublicLeague {
  private kept: { at: number; copy: Promise<LeagueCopy> } | null = null;

  constructor(
    @InjectModel(Game.name) private readonly games: Model<IGame>,
    @InjectModel(Player.name) private readonly players: Model<Player>,
  ) {}

  copy(maxAge = TTL_MS): Promise<LeagueCopy> {
    if (this.kept && Date.now() - this.kept.at < maxAge) return this.kept.copy;
    const entry = { at: Date.now(), copy: this.read() };
    this.kept = entry;
    // A failure is not kept: the next page tries again
    entry.copy.catch(() => {
      if (this.kept === entry) this.kept = null;
    });
    return entry.copy;
  }

  async game(season: number, number: number) {
    const key = gameKey(season, number);
    return (
      (await this.copy()).games.get(key) ??
      (await this.copy(MISS_TTL_MS)).games.get(key)
    );
  }

  async player(id: string) {
    return (
      (await this.copy()).players.get(id) ??
      (await this.copy(MISS_TTL_MS)).players.get(id)
    );
  }

  private async read(): Promise<LeagueCopy> {
    const [games, players, names] = await Promise.all([
      this.games
        .find({
          ...LEAGUE_GAMES,
          status: EnumGameStatus.Published,
          deletedAt: null,
        })
        .select({
          season: 1,
          number: 1,
          playedAt: 1,
          updatedAt: 1,
          'teams.id': 1,
          'teams.color': 1,
          'statistics.playerId': 1,
          'statistics.teamId': 1,
          'statistics.isCaptain': 1,
          'statistics.isMVP': 1,
          'metadata.captainFirstDraft': 1,
          'metadata.scoreFirstDraft': 1,
          'metadata.scoreSecondDraft': 1,
        })
        .sort({ season: -1, number: -1 })
        .lean<(IGame & { updatedAt?: Date })[]>()
        .exec(),
      this.players
        .find()
        .select({
          number: 1,
          position: 1,
          'metadata.byCareer.totalGames': 1,
          'metadata.byCareer.totalGoals': 1,
          'metadata.byCareer.totalAssists': 1,
          'metadata.byCareer.totalMvp': 1,
        })
        .lean<(Player & { _id: unknown })[]>()
        .exec(),
      playerNames(this.players),
    ]);
    const nameOf = (id: unknown) => names.get(String(id))?.displayName;
    return {
      games: new Map(
        games.map(g => [gameKey(g.season, g.number), shownGame(g, nameOf)]),
      ),
      players: new Map(
        players.map(p => {
          const career = p.metadata?.byCareer;
          const id = String(p._id);
          return [
            id,
            {
              id,
              name: nameOf(id) ?? '',
              number: p.number,
              position: p.position,
              games: career?.totalGames ?? 0,
              goals: career?.totalGoals ?? 0,
              assists: career?.totalAssists ?? 0,
              mvp: career?.totalMvp ?? 0,
            },
          ];
        }),
      ),
    };
  }
}

/** The teams in the order of the site: the one of the first captain, then the other. */
function shownGame(
  game: IGame & { updatedAt?: Date },
  nameOf: (id: unknown) => string | undefined,
): PublicGame {
  const rows = game.statistics ?? [];
  const captains = game.teams.map(team =>
    rows.find(s => s.isCaptain && String(s.teamId) === String(team.id)),
  );
  const first = String(game.metadata?.captainFirstDraft ?? '');
  const order =
    first && String(captains[1]?.playerId ?? '') === first ? [1, 0] : [0, 1];
  const scores = [
    game.metadata?.scoreFirstDraft ?? 0,
    game.metadata?.scoreSecondDraft ?? 0,
  ];
  const [a, b] = order.map((at, place): PublicTeam => {
    const captain = captains[at] && nameOf(captains[at].playerId);
    return {
      ...(captain ? { captain } : {}),
      name: captain
        ? `Team ${captain}`
        : (COLORS[game.teams[at]?.color as string] ??
          (at === 0 ? 'Yellow' : 'Red')),
      score: scores[place],
    };
  });
  const played = new Date(game.playedAt);
  return {
    season: game.season,
    number: game.number,
    day: played.toISOString().slice(0, 10),
    changedAt: (game.updatedAt ?? played).toISOString(),
    teams: [a, b],
    mvp: rows.filter(s => s.isMVP).flatMap(s => nameOf(s.playerId) ?? []),
  };
}
