import {
  BadRequestException,
  Controller,
  Get,
  ParseEnumPipe,
  ParseIntPipe,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../shared/decorators/public.decorator';
import type { Request } from 'express';
import { isSignedIn } from '../players/utils/player-names';
import { ChartsService } from './charts.service';

/** The rating system a top is made by: the new one (total points) or the old one. */
export enum TopPlayersSystem {
  TotalPoints = 'total-points',
  Ancient = 'ancient',
}

export const MAX_TOP_PLAYERS = 100;

// Read-only statistics, open to everyone
@Public()
@ApiTags('charts')
@Controller('charts')
export class ChartsController {
  constructor(private readonly chartsService: ChartsService) {}

  @ApiQuery({ name: 'system', required: true, enum: TopPlayersSystem })
  @ApiQuery({ name: 'season', required: true, type: Number })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1, maximum: MAX_TOP_PLAYERS },
  })
  @ApiOkResponse({ type: Array })
  @ApiBadRequestResponse({ description: 'Bad Request' })
  @ApiInternalServerErrorResponse({
    description: 'Internal Server Error',
  })
  @Get('top-players')
  async topPlayers(
    @Query('system', new ParseEnumPipe(TopPlayersSystem))
    system: TopPlayersSystem,
    @Query('season', ParseIntPipe) season: number,
    @Req() req: Request,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
  ) {
    if (limit !== undefined && (limit < 1 || limit > MAX_TOP_PLAYERS)) {
      throw new BadRequestException(`limit is from 1 to ${MAX_TOP_PLAYERS}`);
    }
    return system === TopPlayersSystem.TotalPoints
      ? await this.chartsService.topTotalPointsPlayers({
          season,
          limit,
          signedIn: isSignedIn(req),
        })
      : await this.chartsService.topAncientRatingSystemPlayers({
          season,
          limit,
          signedIn: isSignedIn(req),
        });
  }
}
