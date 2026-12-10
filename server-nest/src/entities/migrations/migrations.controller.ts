import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiBody,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { z } from 'zod';
import { Player } from '../players';
import { MigrationsService } from './migrations.service';

export class PlayerCreationDTO {
  @ApiProperty({ required: true, type: String })
  nickname: string;
  number: number;

  @ApiProperty({ required: true })
  user: {
    email: string;
    name?: string;
    surname?: string;
  };
}

// Dry run by default: the run writes only with an explicit `apply: true`.
// `.strict()`: a typo in a key is a 400, not a silent dry run
export const RecalculateGamesDTO = z
  .object({ apply: z.boolean().default(false) })
  .strict();
// A request without a body is a valid dry run
export const RecalculateGamesBody = RecalculateGamesDTO.prefault({});

@ApiTags('migrations')
@Controller('migrations')
export class MigrationsController {
  constructor(private readonly migrationsService: MigrationsService) {}

  @ApiOkResponse({ type: Array })
  @ApiBadRequestResponse({ description: 'Bad Request' })
  @ApiInternalServerErrorResponse({
    description: 'Internal Server Error',
  })
  // Changes data, so it is a POST (ADMIN only by default)
  @Post('convert-players-user-to-uuid')
  async getPlayersSeasonsTotalPoints(): Promise<Player[]> {
    const players = await this.migrationsService.convertPlayerUserToUUID();
    await this.migrationsService.record('convert-players-user-to-uuid', {
      players: players.length,
    });
    return players;
  }

  // S3.14. Writes only with `apply: true`; ADMIN only by default
  @Post('recalculate-games')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many games and players are (would be) changed, the skipped games with the reason and the failed batches',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async recalculateGames(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.recalculateGames(body);
    if (body.apply)
      await this.migrationsService.record('recalculate-games', report);
    return report;
  }

  // S8.7. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('revoke-legacy-passwords')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many accounts there are, how many still have a SHA-512 hash, how many were revoked',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async revokeLegacyPasswords(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.revokeLegacyPasswords(body);
    if (body.apply)
      await this.migrationsService.record('revoke-legacy-passwords', report);
    return report;
  }

  // S10.88. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('migrate-positions')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many players, games and statistic rows hold the old forward code FRWD and how many were changed to FWD',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async migratePositions(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.migratePositions(body);
    if (body.apply)
      await this.migrationsService.record('migrate-positions', report);
    return report;
  }

  // S10.89. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('set-game-author')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many games have no author yet and how many got the first of their editors',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async setGameAuthor(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.setGameAuthor(body);
    if (body.apply)
      await this.migrationsService.record('set-game-author', report);
    return report;
  }

  // S10.87. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('rename-football-terms')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many games and statistic rows hold the old field names (passes, goalsByLeg, goalsByAuto, isTransfer) and how many games were changed',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async renameFootballTerms(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.renameFootballTerms(body);
    if (body.apply)
      await this.migrationsService.record('rename-football-terms', report);
    return report;
  }

  // S10.88. The ledger: which migrations were applied to this database and when
  @Get('status')
  @ApiOkResponse({
    description:
      'Every known migration with its kind, whether it was applied, how many times and when',
  })
  async status() {
    return await this.migrationsService.status();
  }
}
