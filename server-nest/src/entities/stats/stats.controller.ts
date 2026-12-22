import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { openApiRef, statsRangeQuerySchema } from '@sfl/schemas';
import type { StatsRangeQuery } from '@sfl/schemas';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { StatsService } from './stats.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  // The statistics of the league are public (S10.30)
  @Public()
  @Get('players')
  @ApiQuery({ name: 'from', required: false, type: String, example: '2026-30' })
  @ApiQuery({ name: 'to', required: false, type: String, example: '2027-4' })
  @ApiOkResponse({ schema: openApiRef('StatsRange') })
  async players(
    @Query(new ZodValidationPipe(statsRangeQuerySchema)) query: StatsRangeQuery,
  ) {
    return await this.stats.range(query);
  }
}
