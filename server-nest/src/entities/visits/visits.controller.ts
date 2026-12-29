import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBody, ApiQuery, ApiTags } from '@nestjs/swagger';
import { openApiRef, VISIT_RANGES, visitInputSchema } from '@sfl/schemas';
import type { VisitInput, VisitRange } from '@sfl/schemas';
import { z } from 'zod';

import { Answers } from 'src/shared/decorators/answers.decorator';
import { Can } from 'src/shared/decorators/can.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { VisitsService } from './visits.service';

@ApiTags('visits')
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  /** The site sends it without a token and cookies: there is nobody to tie the visit to. */
  @Public()
  @Post()
  @HttpCode(202)
  @ApiBody({ schema: openApiRef('VisitInput') })
  @Answers(null)
  async count(
    @Body(new ZodValidationPipe(visitInputSchema)) visit: VisitInput,
    @Headers('user-agent') browser?: string,
  ) {
    await this.visits.count(visit, browser);
  }

  @Can('visits.read')
  @ApiQuery({ name: 'range', required: false, enum: [...VISIT_RANGES] })
  @Answers('VisitsReport')
  @Get()
  report(
    @Query('range', new ZodValidationPipe(z.enum(VISIT_RANGES).default('week')))
    range: VisitRange,
  ) {
    return this.visits.report(range);
  }
}
