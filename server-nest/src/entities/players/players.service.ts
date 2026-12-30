import {
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import mongoose, { Model, Types } from 'mongoose';
import { FileLoggerService } from 'src/shared/services/logger.service';
import {
  CAPTAINS_CALENDARS,
  resolveCalendar,
  TOURNAMENT_MAX_CAPTAINS,
  canJoinTournament,
  tournamentGames,
} from '@sfl/domain';
import type {
  EnumPlayerPosition,
  EnumPlayerPositionDetail,
  ShownBirthdayDTO,
  TournamentEntrants,
} from '@sfl/schemas';
import { EnumGameStatus, Game, IGame } from '../games/game.schema';
import { LEAGUE_GAMES } from '../games/league-games';
import { Media } from '../media/media.schema';
import { SeasonLockService } from '../seasons/season-lock.service';
import { ImagesService } from 'src/shared/images/images.service';
import { AccountActor, UsersService } from '../users/users.service';
import { Player, ServerPlayer } from './players.schema';
import { refusal } from 'src/shared/utils/refusal';
import { playerNames, type PlayerNames } from './utils/player-names';

/** An id kept as an ObjectId or a string, as text. */
const idText = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

/** A change of a player: `null` clears the field. */
type PlayerPatch = {
  [K in keyof ServerPlayer]?: ServerPlayer[K] | null;
};

@Injectable()
export class PlayersService {
  constructor(
    @InjectModel(Player.name)
    private playerModel: Model<Player>,

    @InjectModel(Game.name)
    private gameModel: Model<IGame>,

    @InjectModel(Media.name)
    private mediaModel: Model<Media>,

    @Optional()
    private usersService: UsersService,

    private readonly logger: FileLoggerService,

    private readonly images: ImagesService,

    private readonly seasonLock: SeasonLockService,
  ) {}

  async findById(id: string): Promise<ServerPlayer> {
    const player = await this.playerModel.findById(id).populate('user').exec();
    if (!player) {
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }

    return player.toJSON();
  }

  /** The birth date of the person behind the player, `1991-03-02`, or undefined (S10.106). */
  async birthDayOf(id: string): Promise<string | undefined> {
    const player = await this.playerModel
      .findById(id)
      .select('user')
      .populate({ path: 'user', select: 'birthDate' })
      .lean<{ user?: { birthDate?: Date | null } }>()
      .exec();
    const date = player?.user?.birthDate;
    return date instanceof Date ? date.toISOString().slice(0, 10) : undefined;
  }

  /** The names of every player, by id (S10.95). */
  names(): Promise<Map<string, PlayerNames>> {
    return playerNames(this.playerModel);
  }

  /** The birthdays of the coming week, of the players who agreed to show them (S10.180). */
  async birthdays(): Promise<ShownBirthdayDTO[]> {
    const shown = await this.usersService.birthdays();
    if (!shown.length) return [];
    // Not `lean()`: the id of the account is a UUID, a plain read gives it as binary
    const players = await this.playerModel
      .find(
        { user: { $in: shown.map(b => new mongoose.Types.UUID(b.id)) } },
        'user',
      )
      .exec();
    const playerOf = new Map(players.map(p => [String(p.user), String(p._id)]));
    return shown.flatMap(({ id, ...birthday }) => {
      const playerId = playerOf.get(id);
      return playerId ? [{ playerId, ...birthday }] : [];
    });
  }

  /** The user behind the player, or null if there is no such player. */
  async personOf(id: string): Promise<{ userId: string } | null> {
    const player = await this.playerModel
      .findById(id)
      .select('user')
      .lean()
      .exec();

    return player ? { userId: player.user.toString() } : null;
  }

  async find(
    { ids }: { ids?: Types.ObjectId[] },
    includeMetadata = false,
  ): Promise<ServerPlayer[]> {
    const excludeFields = [includeMetadata ? '' : '-metadata'];

    return await this.playerModel
      .find({
        ...(ids ? { _id: { $in: ids } } : {}),
      })
      .select(excludeFields.join(' '))
      .populate('user')
      .exec();
  }

  /** `null` takes the field away: a player without a number has no `number` at all (S10.184). */
  async patch(id: string, player: PlayerPatch): Promise<ServerPlayer> {
    const entries = Object.entries(player);
    const $set = Object.fromEntries(entries.filter(([, v]) => v !== null));
    const $unset = Object.fromEntries(
      entries.filter(([, v]) => v === null).map(([key]) => [key, 1]),
    );
    const updated = await this.playerModel
      .findByIdAndUpdate(id, { $set, $unset }, { returnDocument: 'after' })
      .populate('user')
      .exec();

    if (!updated) {
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }

    return updated;
  }

  /**
   * The entrants of a season and the calendar of the organizer. The calendar calls the captains by
   * nickname, and a nickname may be a hidden surname, so the server finds the players (S10.95).
   */
  async tournament(season: number): Promise<TournamentEntrants> {
    const names = CAPTAINS_CALENDARS[season] ?? [];
    const [playerIds, players] = await Promise.all([
      this.tournamentEntrants(season),
      names.length
        ? this.playerModel
            .find({}, { user: 1 })
            .populate({ path: 'user', select: 'nickname' })
            .lean<{ _id: unknown; user?: { nickname?: string } | null }[]>()
            .exec()
        : [],
    ]);
    return {
      season,
      playerIds,
      ...resolveCalendar(
        names,
        players.map(p => ({
          id: String(p._id),
          nickname: p.user?.nickname ?? '',
        })),
      ),
    };
  }

  /** The entrants of the captains tournament of a season (S10.138). */
  async tournamentEntrants(season: number): Promise<string[]> {
    const players = await this.playerModel
      .find({ tournamentSeasons: season }, { _id: 1 })
      .sort({ _id: 1 })
      .lean()
      .exec();
    return players.map(p => String(p._id));
  }

  /**
   * A player joins the captains tournament of a season (S10.138): at most 10 entrants, and after
   * the start only while the pairs left fit the games left (`canJoinTournament`). Joining twice
   * changes nothing.
   */
  async joinTournament(id: string, season: number): Promise<string[]> {
    const player = await this.playerModel
      .findById(id)
      .select('user')
      .populate({ path: 'user', select: 'archivedAt deceasedAt' })
      .lean<{ user?: { archivedAt?: Date; deceasedAt?: Date } }>()
      .exec();
    if (!player) throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    await this.seasonLock.assertOpen(season);
    if (player.user?.archivedAt || player.user?.deceasedAt) {
      throw new ConflictException(refusal('PLAYER_CLOSED'));
    }
    const entrants = await this.tournamentEntrants(season);
    const games = await this.gameModel
      .find(
        { ...LEAGUE_GAMES, season, status: EnumGameStatus.Published },
        {
          number: 1,
          status: 1,
          'metadata.captainFirstDraft': 1,
          'metadata.captainSecondDraft': 1,
          'metadata.scoreFirstDraft': 1,
          'metadata.scoreSecondDraft': 1,
        },
      )
      .lean()
      .exec();
    const verdict = canJoinTournament(
      tournamentGames(
        games.map(g => ({
          status: String(g.status),
          number: g.number,
          metadata: g.metadata
            ? {
                captainFirstDraft: idText(g.metadata.captainFirstDraft),
                captainSecondDraft: idText(g.metadata.captainSecondDraft),
                scoreFirstDraft: g.metadata.scoreFirstDraft,
                scoreSecondDraft: g.metadata.scoreSecondDraft,
              }
            : null,
        })),
      ),
      entrants,
      id,
    );
    if ('reason' in verdict) {
      throw new ConflictException(
        verdict.reason === 'full'
          ? `The captains tournament has ${TOURNAMENT_MAX_CAPTAINS} entrants already`
          : 'Too late to join: the pairs left do not fit the games left of the regular stage',
      );
    }
    await this.playerModel
      .updateOne({ _id: id }, { $addToSet: { tournamentSeasons: season } })
      .exec();
    return this.tournamentEntrants(season);
  }

  /** A player leaves the tournament of a season (an injury): the games played stay. */
  async leaveTournament(id: string, season: number): Promise<string[]> {
    await this.seasonLock.assertOpen(season);
    const done = await this.playerModel
      .updateOne({ _id: id }, { $pull: { tournamentSeasons: season } })
      .exec();
    if (!done.matchedCount)
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    return this.tournamentEntrants(season);
  }

  async create(player: {
    userId: string | Types.UUID;
    number?: number;
    note?: string;
    position?: EnumPlayerPosition;
    positionDetail?: EnumPlayerPositionDetail;
    startYear?: number;
  }): Promise<any> {
    const { userId, ...fields } = player;
    const { id } = await this.playerModel.create({
      ...fields,
      user: new mongoose.Types.UUID(userId),
      note: player.note ?? '',
    });

    return await this.playerModel.findById(id).populate('user').exec();
  }

  /**
   * Creates players with their users, all or nothing. MongoDB transactions need
   * a replica set, so a failure removes whatever was already created.
   */
  async createWithUsers(
    inputs: {
      nickname?: string;
      number?: number;
      note?: string;
      position?: EnumPlayerPosition;
      positionDetail?: EnumPlayerPositionDetail;
      startYear?: number;
      user: {
        email?: string;
        name?: string;
        surname?: string;
        surnameHidden?: boolean;
        nicknameHidden?: boolean;
        birthDate?: Date;
      };
    }[],
    roleIds: string[],
  ): Promise<any[]> {
    const emails = inputs.flatMap(({ user }) => user.email ?? []);
    if (new Set(emails).size !== emails.length) {
      throw new ConflictException('Emails in the request must be unique');
    }

    const created: { playerId?: string; userId: string }[] = [];
    try {
      const players: any[] = [];

      for (const { user: userBody, nickname, ...playerBody } of inputs) {
        const user = await this.usersService.createUser({
          ...userBody,
          // The nickname is of the person (S10.155)
          ...(nickname ? { nickname } : {}),
          roles: roleIds,
        });
        const entry: { playerId?: string; userId: string } = {
          userId: user.id.toString(),
        };
        created.push(entry);

        const player = await this.create({ ...playerBody, userId: user.id });
        entry.playerId = player.id;
        players.push(player);
      }

      return players;
    } catch (error) {
      this.logger.error('Failed to create players, rolling back', {
        created: created.length,
        error,
      });

      for (const { playerId, userId } of created) {
        if (playerId) {
          await this.playerModel.findByIdAndDelete(playerId).exec();
        }
        await this.usersService.deleteUserById(userId);
      }

      throw error;
    }
  }

  /**
   * The person leaves the league (S8.32): the account goes to the archive, the player, the
   * games and the photos stay. The account must be below the actor (S13.1).
   */
  async archive(id: string, actor: AccountActor): Promise<ServerPlayer> {
    const person = await this.personOf(id);
    if (!person) throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    await this.usersService.archive(person.userId, actor);
    return this.findById(id);
  }

  /**
   * The player stays in the games and the statistics, the person goes (S8.4):
   * the user loses name, surname, nickname, avatar, age and email, so the player
   * is shown as "Former player ..." (`displayNames`)
   * (see `UsersService.anonymize`), the photos lose the
   * link to the player. Safe to repeat.
   */
  async anonymize(id: string, actor: AccountActor): Promise<ServerPlayer> {
    const player = await this.playerModel.findById(id).populate('user').exec();
    if (!player) {
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }

    await this.usersService.anonymize(player.user.id.toString(), actor);
    await this.mediaModel.updateMany(
      { playerIds: new Types.ObjectId(id) },
      { $pull: { playerIds: new Types.ObjectId(id) } },
    );
    await this.playerModel
      .updateOne(
        { _id: id },
        {
          // A tag may tell who the person was (S14.7); `nickname` is left in old records only (S10.95)
          $unset: { tagIds: 1, photo: 1, nickname: 1 },
        },
        { strict: false },
      )
      .exec();
    await this.images.removeAvatar(player.photo);

    return await this.findById(id);
  }
}
