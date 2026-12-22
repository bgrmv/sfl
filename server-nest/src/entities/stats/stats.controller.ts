import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { openApiRef, statsRangeQuerySchema } from '@sfl/schemas';
import type { StatsRangeQuery } from '@sfl/schemas';
import { Public } from 'src/shared/decorators/public.decorator';
import type { Request } from 'express';
import { PermissionsService } from '../permissions/permissions.service';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { StatsService } from './stats.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(
    private readonly stats: StatsService,
    private readonly permissions: PermissionsService,
  ) {}

  // The statistics of the league are public (S10.30)
  @Public()
  @Get('players')
  @ApiQuery({ name: 'from', required: false, type: String, example: '2026-30' })
  @ApiQuery({ name: 'to', required: false, type: String, example: '2027-4' })
  @ApiQuery({
    name: 'drafts',
    required: false,
    type: String,
    example: '1',
    description: 'Count the drafts too: only for those who confirm games',
  })
  @ApiOkResponse({ schema: openApiRef('StatsRange') })
  async players(
    @Query(new ZodValidationPipe(statsRangeQuerySchema)) query: StatsRangeQuery,
    @Req() req: Request,
  ) {
    // The drafts are a preview for those who confirm games, as in the list of games
    const roles = (req as { user?: { roles?: string[] } }).user?.roles ?? [];
    const drafts =
      query.drafts === '1' &&
      (await this.permissions.allows(roles, 'games.confirm'));
    return await this.stats.range(query, drafts);
  }
}
