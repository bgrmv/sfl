import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Game, IGame } from '../games/game.schema';
import { Player } from '../players';
import { nameView, playerNames } from '../players/utils/player-names';

@Injectable()
export class ChartsService {
  constructor(
    @InjectModel(Player.name)
    private playerModel: Model<Player>,

    @InjectModel(Game.name)
    private gameModel: Model<IGame>,
  ) {}

  private async named<T extends { id: unknown }>(top: T[], signedIn: boolean) {
    const names = await playerNames(this.playerModel, nameView(signedIn));
    return top.map(row => ({
      ...row,
      displayName: names.get(String(row.id))?.displayName ?? '',
    }));
  }

  async topTotalPointsPlayers({
    season,
    limit = 20,
    signedIn = false,
  }: {
    season: number;
    limit: number;
    signedIn?: boolean;
  }): Promise<
    {
      id: string;
      displayName: string;
      ancientRatingSystem: {
        plusMinus: number;
        lastResult: number;
        totalPoints: number;
      };
    }[]
  > {
    const top = await this.playerModel
      .aggregate(
        [
          {
            $match: {
              [`metadata.bySeason.${season}.ancientRatingSystem.totalPoints`]: {
                $exists: 1,
                $ne: null,
                $gt: 0,
              },
            },
          },
          {
            $project: {
              _id: '$_id',
              id: '$_id',
              totalPoints: `$metadata.bySeason.${season}.ancientRatingSystem.totalPoints`,
            },
          },
          {
            $sort: {
              totalPoints: -1,
            },
          },
          { $limit: limit },
          // Public data: only what the chart labels need (S8.10)
          {
            $project: {
              _id: 0,
              id: 1,
              totalPoints: 1,
            },
          },
        ],
        { maxTimeMS: 60000, allowDiskUse: true },
      )
      .exec();
    return await this.named(top, signedIn);
  }

  async topAncientRatingSystemPlayers({
    season,
    limit = 20,
    signedIn = false,
  }: {
    season: number;
    limit: number;
    signedIn?: boolean;
  }): Promise<
    {
      id: string;
      displayName: string;
      ancientRatingSystem: {
        plusMinus: number;
        lastResult: number;
        totalPoints: number;
      };
    }[]
  > {
    const top = await this.playerModel
      .aggregate(
        [
          {
            $match: {
              [`metadata.bySeason.${season}.ancientRatingSystem.totalPoints`]: {
                $exists: 1,
                $ne: null,
                $gt: 0,
              },
            },
          },
          {
            $project: {
              _id: '$_id',
              id: '$_id',
              ancientRatingSystem: `$metadata.bySeason.${season}.ancientRatingSystem`,
            },
          },
          {
            $sort: {
              'ancientRatingSystem.totalPoints': -1,
              'ancientRatingSystem.plusMinus': -1,
              'ancientRatingSystem.lastResult': -1,
            },
          },
          { $limit: limit },
          // Public data: only what the chart labels need (S8.10)
          {
            $project: {
              _id: 0,
              id: 1,
              ancientRatingSystem: 1,
            },
          },
        ],
        { maxTimeMS: 60000, allowDiskUse: true },
      )
      .exec();
    return await this.named(top, signedIn);
  }
}
