import { toOpenApi } from 'src/shared/utils/to-open-api';
import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseBoolPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiExtraModels,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { seasonParam } from 'src/shared/utils/season-param';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import {
  CreatePlayersDTO,
  CreatePlayersDTOOutput,
  RecalculateFullSeasonDTO,
  RecalculateFullSeasonDTOOutput,
  RecalculateSeasonDTO,
  RecalculateSeasonDTOOutput,
  UpdatePlayerDTO,
  UpdatePlayerDTOOutput,
} from './players.dto';
import { Public } from '../../shared/decorators/public.decorator';
import { FileLoggerService } from '../../shared/services/logger.service';
import { actorOf, UsersService } from '../users/users.service';
import { isSignedIn } from './utils/player-names';
import {
  newcomerMark,
  presentPlayer,
  type PlayerReader,
} from './utils/present-player';

/** The account of a player, whether the user is read with him or only referenced. */
const userIdOf = (player: { user?: unknown }): string => {
  const user = player.user as { _id?: unknown } | string | null | undefined;
  if (!user) return '';
  return typeof user === 'object' && '_id' in user
    ? String(user._id)
    : String(user);
};
import { Player, ServerPlayer } from './players.schema';
import { PlayerMetadataService, TransactionService } from '../statistics';
import { PlayersService } from './players.service';
import { Can } from '../../shared/decorators/can.decorator';
import { PermissionsService } from '../permissions/permissions.service';
import { refusal } from 'src/shared/utils/refusal';

export class PlayerCreationDTO {
  @ApiProperty({ required: false, type: String })
  nickname?: string;
  number: number;

  @ApiProperty({ required: true })
  user: {
    email?: string;
    name?: string;
    surname?: string;
  };
}

// TODO: look the USER role up by name instead of a fixed id
const USER_ROLE_ID = '658ddee2f71a72e6d8ea95f8';

function assertObjectId(id: string, name = 'id'): void {
  if (!Types.ObjectId.isValid(id) || id.length !== 24) {
    throw new BadRequestException(`Invalid ${name}`);
  }
}

@ApiTags('players')
@Controller('players')
export class PlayersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly playersService: PlayersService,
    private readonly playerMetadata: PlayerMetadataService,
    private readonly transactions: TransactionService,
    private readonly logger: FileLoggerService,
    private readonly permissions: PermissionsService,
  ) {}

  private async readerOf(req: object): Promise<PlayerReader> {
    const roles = (req as { user?: { roles?: string[] } }).user?.roles ?? [];
    // The edit and details screens need the full record (S8.28)
    if (await this.permissions.allows(roles, 'players.edit')) return 'keeper';
    if (await this.permissions.allows(roles, 'games.confirm')) return 'staff';
    return isSignedIn(req) ? 'user' : 'guest';
  }

  /** The full record with the names, for who keeps players. */
  private async shown(...players: ServerPlayer[]) {
    const names = await this.playersService.names();
    return players.map(p =>
      presentPlayer(p, names.get(String(p.id)), 'keeper'),
    );
  }

  @Public()
  @Get()
  @ApiQuery({
    name: 'includeMetadata',
    type: Boolean,
    required: false,
  })
  @ApiQuery({ name: 'ids', required: false, type: String, isArray: true })
  @ApiBadRequestResponse({ description: 'Invalid ids' })
  @Answers(['Player'])
  async find(
    @Req() req: Request,
    @Query('ids') ids?: string | string[],
    @Query('includeMetadata', new ParseBoolPipe({ optional: true }))
    includeMetadata = false,
  ) {
    this.logger.info('Find players', { ids, includeMetadata });

    // `ids` is a comma-separated string or a repeated parameter
    const idsList = (Array.isArray(ids) ? ids : (ids ?? '').split(','))
      .map(id => id.trim())
      .filter(Boolean);
    idsList.forEach(id => assertObjectId(id, 'ids'));

    const reader = await this.readerOf(req);
    const players = await this.playersService.find(
      {
        ids:
          ids === undefined
            ? undefined
            : idsList.map(id => new Types.ObjectId(id)),
      },
      includeMetadata,
    );

    // The games of the person as a fan (S10.141): one read for the whole list
    const tallies = await this.usersService.fanTallies(
      players.map(p => userIdOf(p)).filter(Boolean),
    );
    const names = await this.playersService.names();
    return players.map(player => {
      const shown = {
        ...presentPlayer(player, names.get(String(player.id)), reader),
        ...(includeMetadata ? newcomerMark(player) : {}),
      };
      const fanGames = tallies.get(userIdOf(player));
      return fanGames ? { ...shown, fanGames } : shown;
    });
  }

  /** Who has a birthday in this month or the next three, but of who hides it (S10.235). Before ':id'. */
  @Public()
  @Get('birthdays')
  @Answers(['ShownBirthday'])
  birthdays() {
    return this.playersService.birthdays();
  }

  @Public()
  @Get('tournament/:season')
  @ApiOkResponse({
    description:
      'The entrants of the captains tournament of the season (S10.138) and the calendar of the organizer by the ids of the players; `unknown` only for the staff',
  })
  @ApiBadRequestResponse({ description: 'Invalid season' })
  @Answers('TournamentEntrants')
  async tournamentEntrants(
    @Req() req: Request,
    @Param('season') season: string,
  ) {
    const reader = await this.readerOf(req);
    const answer = await this.playersService.tournament(seasonParam(season));
    // A name of the calendar may be a surname: only the staff reads it (S10.95)
    if (reader === 'staff' || reader === 'keeper') return answer;
    return {
      season: answer.season,
      playerIds: answer.playerIds,
      calendar: answer.calendar,
    };
  }

  @Can('tournament.entrants')
  @Put(':id/tournament/:season')
  @ApiOkResponse({ description: 'The entrants after the change' })
  @ApiBadRequestResponse({ description: 'Invalid id or season' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  @ApiConflictResponse({
    description:
      'Already 10 entrants, too late (the pairs left do not fit the games left), or the season is closed',
  })
  @Answers('TournamentEntrants')
  async joinTournament(
    @Param('id') id: string,
    @Param('season') season: string,
  ) {
    assertObjectId(id);
    const year = seasonParam(season);
    await this.playersService.joinTournament(id, year);
    return await this.playersService.tournament(year);
  }

  @Can('tournament.entrants')
  @Delete(':id/tournament/:season')
  @ApiOkResponse({ description: 'The entrants after the change' })
  @ApiBadRequestResponse({ description: 'Invalid id or season' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  @ApiConflictResponse({ description: 'The season is closed' })
  @Answers('TournamentEntrants')
  async leaveTournament(
    @Param('id') id: string,
    @Param('season') season: string,
  ) {
    assertObjectId(id);
    const year = seasonParam(season);
    await this.playersService.leaveTournament(id, year);
    return await this.playersService.tournament(year);
  }

  @ApiOkResponse({ type: Player })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  @Public()
  @Get(':id')
  async findById(@Req() req: Request, @Param('id') id: string) {
    assertObjectId(id);

    const reader = await this.readerOf(req);
    const player = await this.playersService.findById(id);
    // The card of the staff shows the birth date; nobody else gets it (S10.106)
    const names = await this.playersService.names();
    return {
      ...presentPlayer(
        player,
        names.get(id),
        reader,
        reader === 'keeper'
          ? await this.playersService.birthDayOf(id)
          : undefined,
      ),
      ...newcomerMark(player),
    };
  }

  @Can('players.edit')
  @Patch(':id')
  @ApiBadRequestResponse({ description: 'Invalid body or id' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  @ApiBody({ schema: toOpenApi(UpdatePlayerDTO) })
  @Answers('Player')
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdatePlayerDTO))
    { user: userBody, nickname, ...playerBody }: UpdatePlayerDTOOutput,
  ) {
    assertObjectId(id);

    // The user comes from the player, so the body cannot point to someone else
    const person = await this.playersService.personOf(id);
    if (!person) {
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }

    // The nickname is of the person (S10.155)
    await this.usersService.patchPerson(
      person.userId,
      { ...userBody, ...(nickname === undefined ? {} : { nickname }) },
      actorOf(req),
    );
    const updatedPlayer = await this.playersService.patch(id, playerBody);

    return (await this.shown(updatedPlayer))[0];
  }

  @Can('players.edit')
  @Post()
  @ApiExtraModels(PlayerCreationDTO)
  @ApiBody({
    schema: {
      type: 'object',
      required: ['players'],
      properties: {
        players: {
          type: 'array',
          items: { $ref: getSchemaPath(PlayerCreationDTO) },
        },
      },
    },
  })
  @ApiResponse({ type: Player, isArray: true, status: 201 })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({ description: 'The email is already taken' })
  async create(
    @Body(new ZodValidationPipe(CreatePlayersDTO))
    { players }: CreatePlayersDTOOutput,
  ) {
    // All or nothing: a failure rolls back and answers with an error status
    const created = await this.playersService.createWithUsers(players, [
      USER_ROLE_ID,
    ]);

    return await this.shown(...created);
  }

  /** Into the archive (S8.32): the player and the account stay, the person leaves the lists. */
  @Can('players.delete')
  @Delete(':id')
  @ApiOkResponse({ type: Player })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  @ApiConflictResponse({ description: 'The person is marked as deceased' })
  async delete(@Req() req: Request, @Param('id') id: string) {
    assertObjectId(id);

    const archived = await this.playersService.archive(id, actorOf(req));
    return (await this.shown(archived))[0];
  }

  // The person leaves, the statistics stay (S8.4, docs/privacy.md). Admin only by default.
  @Can('players.delete')
  @Post(':id/anonymize')
  @ApiOkResponse({ type: Player })
  @ApiBadRequestResponse({ description: 'Invalid id' })
  @ApiNotFoundResponse({ description: 'Player is not found' })
  async anonymize(@Req() req: Request, @Param('id') id: string) {
    assertObjectId(id);

    const left = await this.playersService.anonymize(id, actorOf(req));
    return (await this.shown(left))[0];
  }

  // Not public: the global AuthGuard requires a token (S0.1)
  @Can('players.delete')
  @Post('recalculations')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['seasonId', 'playerIds'],
      properties: {
        seasonId: { type: 'integer' },
        playerIds: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  @ApiOkResponse({ description: 'Recalculation is finished' })
  @ApiBadRequestResponse({
    description: 'Invalid body',
  })
  @ApiInternalServerErrorResponse({
    description: 'Recalculation failed for some players (see `failed`)',
  })
  @Answers(null)
  async recalculateSeason(
    @Body(new ZodValidationPipe(RecalculateSeasonDTO))
    { seasonId, playerIds }: RecalculateSeasonDTOOutput,
  ) {
    this.logger.info('Recalculate player season and career', {
      seasonId,
      playerIds,
    });

    // All or nothing: a failure for one player rolls back the others (S3.5)
    await this.transactions.run(session =>
      this.playerMetadata.recalculatePlayersSeasonAndCareerMetadata(
        seasonId,
        playerIds,
        session,
      ),
    );

    return null;
  }

  // Verification and repair of the statistics of a season: admin only by default.
  // The incremental statistics (ADR 0017) are compared with a calculation from
  // scratch; the values are written only with `apply: true` (S3.27).
  @Can('players.delete')
  @Post('recalculations/full')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['seasonId'],
      properties: {
        seasonId: { type: 'integer' },
        apply: { type: 'boolean', default: false },
      },
    },
  })
  @ApiOkResponse({
    description:
      'The report: the players and fields where the stored statistics differ from the calculated ones',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  @ApiConflictResponse({
    description: 'The games of the season kept changing, nothing was written',
  })
  @Answers({ type: 'object', additionalProperties: true })
  async recalculateFullSeason(
    @Body(new ZodValidationPipe(RecalculateFullSeasonDTO))
    { seasonId, apply }: RecalculateFullSeasonDTOOutput,
  ) {
    this.logger.info('Verify the whole season', { seasonId, apply });

    return await this.playerMetadata.verifySeason(seasonId, apply);
  }
}
