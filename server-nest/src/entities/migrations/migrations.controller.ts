import { Answers } from 'src/shared/decorators/answers.decorator';
import { Body, Controller, Get, Post, UseInterceptors } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiBody,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { z } from 'zod';
import { BeforeMigrationInterceptor } from '../backups/before-migration.interceptor';
import { ClearPublishedGamesInterceptor } from './clear-published-games.interceptor';
import { MigrationsService } from './migrations.service';
import { Can } from '../../shared/decorators/can.decorator';
import { MediaService } from '../media/media.service';
import { PermissionsService } from '../permissions/permissions.service';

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

// S10.234: `includeHidden` also opens who is stored as hidden
export const ShowBirthdaysDTO = z
  .object({
    apply: z.boolean().default(false),
    includeHidden: z.boolean().default(false),
  })
  .strict();
export const ShowBirthdaysBody = ShowBirthdaysDTO.prefault({});

@ApiTags('migrations')
// The report of every migration is its own: counts and ids
@Answers({ type: 'object', additionalProperties: true })
@Controller('migrations')
@Can('migrations.run')
// The dump comes first (S6.12)
@UseInterceptors(BeforeMigrationInterceptor, ClearPublishedGamesInterceptor)
export class MigrationsController {
  constructor(
    private readonly migrationsService: MigrationsService,
    private readonly permissions: PermissionsService,
    private readonly media: MediaService,
  ) {}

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

  // S8.19. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('drop-passwords-and-emails')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many accounts there are, how many hold a password, how many emails go, how many admins can sign in',
  })
  @ApiBadRequestResponse({
    description: 'Invalid body, or no administrator could sign in after it',
  })
  async dropPasswordsAndEmails(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.dropPasswordsAndEmails(body);
    if (body.apply)
      await this.migrationsService.record('drop-passwords-and-emails', report);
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

  // S10.113. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('positions-sea-dune')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many players and statistic rows hold each old direction (LB…RF), the values it does not know, and how many players and games were changed to SEA, HOLD, CENTER, ATTACK, DUNE',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async positionsSeaDune(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.positionsSeaDune(body);
    if (body.apply)
      await this.migrationsService.record('positions-sea-dune', report);
    return report;
  }

  // S10.107. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('split-positions-by-half')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many games and statistic rows have no halves yet, and how many games got both halves in the position of the row',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async splitPositionsByHalf(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.splitPositionsByHalf(body);
    if (body.apply)
      await this.migrationsService.record('split-positions-by-half', report);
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

  // S10.142. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('game-review-status')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many drafts are confirmed by their creator and how many went on review',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async gameReviewStatus(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.gameReviewStatus(body);
    if (body.apply)
      await this.migrationsService.record('game-review-status', report);
    return report;
  }

  // S10.98. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('move-round-review')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many games still have the old text fields and how many got a review link and text',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async moveRoundReview(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.moveRoundReview(body);
    if (body.apply)
      await this.migrationsService.record('move-round-review', report);
    return report;
  }

  // S10.97. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('team-colors')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many teams and games still have the colour WHITE and how many became YELLOW',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async teamColors(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.teamColors(body);
    if (body.apply) await this.migrationsService.record('team-colors', report);
    return report;
  }

  // S10.135. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('drop-player-captain-flag')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many player cards still have the hand-set captain flag and how many lost it',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async dropPlayerCaptainFlag(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.dropPlayerCaptainFlag(body);
    if (body.apply)
      await this.migrationsService.record('drop-player-captain-flag', report);
    return report;
  }

  // S15.3. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('media-copies')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many photos have no copies yet, how many got them, and which files are lost or damaged',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async mediaCopies(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.media.migrate(body);
    if (body.apply) await this.migrationsService.record('media-copies', report);
    return report;
  }

  // S10.155. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('copy-nickname-to-user')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'Which nicknames of players go to their users, which stay because the user has an own one or another person has it',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async copyNicknameToUser(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.copyNicknameToUser(body);
    if (body.apply)
      await this.migrationsService.record('copy-nickname-to-user', report);
    return report;
  }

  // S10.234. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('show-birthdays')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: {
        apply: { type: 'boolean', default: false },
        includeHidden: { type: 'boolean', default: false },
      },
    },
  })
  @ApiOkResponse({
    description:
      'How many people have a birth date, how many of them made no choice and get the day and the month shown, how many hide it: they stay hidden unless `includeHidden` is true',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async showBirthdays(
    @Body(new ZodValidationPipe(ShowBirthdaysBody))
    body: z.output<typeof ShowBirthdaysDTO>,
  ) {
    const report = await this.migrationsService.showBirthdays(body);
    if (body.apply)
      await this.migrationsService.record('show-birthdays', report);
    return report;
  }

  // S10.148. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('forecast-backfill')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many published games have no forecast, how many got one by the careers before them; skipped: games without calculated metadata',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async forecastBackfill(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.forecastBackfill(body);
    if (body.apply)
      await this.migrationsService.record('forecast-backfill', report);
    return report;
  }

  // S10.236. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('recalculate-forecasts')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'How many published games have no forecast (missing) or another one than the rule of today gives (outdated), how many were written; won: games with a winner, upsets: the unexpected wins among them, upTo40 and upTo45: wins with that percent or less; skipped: games without calculated metadata',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async recalculateForecasts(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.recalculateForecasts(body);
    if (body.apply)
      await this.migrationsService.record('recalculate-forecasts', report);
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

  // S8.24. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('ensure-roles')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'Which roles of the hierarchy (ADMIN, EDITOR, MODERATOR, USER) are missing in the database and which were created',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async ensureRoles(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.ensureRoles(body);
    if (body.apply) await this.migrationsService.record('ensure-roles', report);
    return report;
  }

  // S8.25. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('promote-moderators-to-editor')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'The people whose highest role is MODERATOR and how many became EDITOR; their sessions end',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async promoteModeratorsToEditor(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.promoteModeratorsToEditor(body);
    if (body.apply)
      await this.migrationsService.record(
        'promote-moderators-to-editor',
        report,
      );
    return report;
  }

  // S10.96. Dry run by default, writes only with `apply: true`; ADMIN only by default
  @Post('keep-highest-role')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'The people with several roles, the role each keeps, how many were changed; their sessions end',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async keepHighestRole(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.migrationsService.keepHighestRole(body);
    if (body.apply)
      await this.migrationsService.record('keep-highest-role', report);
    return report;
  }

  // S8.28. Dry run by default, writes only with `apply: true`; ADMIN only
  @Post('ensure-permissions')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'Which actions of the catalog have no threshold in the database and which got the default; the stored ones stay',
  })
  @ApiBadRequestResponse({ description: 'Invalid body' })
  async ensurePermissions(
    @Body(new ZodValidationPipe(RecalculateGamesBody))
    body: z.output<typeof RecalculateGamesDTO>,
  ) {
    const report = await this.permissions.ensure(body);
    if (body.apply)
      await this.migrationsService.record('ensure-permissions', report);
    return report;
  }

  // S10.88. The ledger: which migrations were applied to this database and when
  @Get('status')
  @ApiOkResponse({
    description:
      'Every known migration with its kind, whether it was applied, how many times and when',
  })
  @Answers({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  async status() {
    return await this.migrationsService.status();
  }
}
