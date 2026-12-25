import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  openApiRef,
  SEASON_CLOSE_TASK_KEYS,
  seasonCloseReasonSchema,
  type SeasonCloseReason,
} from '@sfl/schemas';
import type { Request } from 'express';
import { Answers } from 'src/shared/decorators/answers.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { seasonParam } from 'src/shared/utils/season-param';
import { Can } from '../../shared/decorators/can.decorator';
import { SeasonsService } from './seasons.service';

const accountOf = (req: Request): string =>
  String((req as { user?: { _id?: string } }).user?._id);

/** The closing of a season: the list of tasks, the results, the lock (S10.140). */
@ApiTags('seasons')
@Controller('seasons')
export class SeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  // The whole staff works in the same season; the list itself is for who closes it
  @Can('games.confirm')
  @Get('closing')
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The season the staff works in and the one that is over and waits to be closed',
  })
  @Answers('SeasonClosingOverview')
  async overview() {
    return await this.seasons.overview();
  }

  @Can('season.close')
  @Get(':season/closing')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The tasks of the closing, the kept results and the journal',
  })
  @Answers('SeasonClosing')
  async closing(@Param('season') season: string) {
    return await this.seasons.closing(seasonParam(season));
  }

  @Can('season.close')
  @Post(':season/closing')
  @ApiResponse({
    status: HttpStatus.CREATED,
    description:
      'The season is closed: its games and entrants take no changes; 409 while a task is open',
  })
  @Answers('SeasonClosing')
  async close(@Param('season') season: string, @Req() req: Request) {
    return await this.seasons.close(seasonParam(season), accountOf(req));
  }

  @Can('season.close')
  @Post(':season/closing/reopen')
  @ApiBody({ schema: openApiRef('SeasonCloseReason') })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The season takes changes again; the reason is in the journal',
  })
  @Answers('SeasonClosing')
  async reopen(
    @Param('season') season: string,
    @Body(new ZodValidationPipe(seasonCloseReasonSchema))
    { reason }: SeasonCloseReason,
    @Req() req: Request,
  ) {
    return await this.seasons.reopen(
      seasonParam(season),
      accountOf(req),
      reason,
    );
  }

  @Can('season.close')
  @Post(':season/closing/tasks/:key')
  @ApiParam({ name: 'key', enum: SEASON_CLOSE_TASK_KEYS })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description:
      'The task is done, again if it was; `games` is checked, not run',
  })
  @Answers('SeasonClosing')
  async run(
    @Param('season') season: string,
    @Param('key') key: string,
    @Req() req: Request,
  ) {
    return await this.seasons.run(seasonParam(season), key, accountOf(req));
  }

  @Can('season.close')
  @Put(':season/closing/tasks/:key/skip')
  @ApiParam({ name: 'key', enum: SEASON_CLOSE_TASK_KEYS })
  @ApiBody({ schema: openApiRef('SeasonCloseReason') })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The task is not needed this time, with a reason',
  })
  @Answers('SeasonClosing')
  async skip(
    @Param('season') season: string,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(seasonCloseReasonSchema))
    { reason }: SeasonCloseReason,
    @Req() req: Request,
  ) {
    return await this.seasons.skip(
      seasonParam(season),
      key,
      accountOf(req),
      reason,
    );
  }

  @Can('season.close')
  @Delete(':season/closing/tasks/:key/skip')
  @ApiParam({ name: 'key', enum: SEASON_CLOSE_TASK_KEYS })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The task is needed after all',
  })
  @Answers('SeasonClosing')
  async unskip(@Param('season') season: string, @Param('key') key: string) {
    return await this.seasons.unskip(seasonParam(season), key);
  }
}
