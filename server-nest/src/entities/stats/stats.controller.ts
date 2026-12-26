import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  openApiRef,
  playerProfileQuerySchema,
  playersCompareQuerySchema,
  playerSeasonGamesQuerySchema,
  statsRangeQuerySchema,
} from '@sfl/schemas';
import type {
  PlayerProfileQuery,
  PlayersCompareQuery,
  PlayerSeasonGamesQuery,
  StatsRangeQuery,
} from '@sfl/schemas';
import { Answers } from 'src/shared/decorators/answers.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import type { Request } from 'express';
import { PermissionsService } from '../permissions/permissions.service';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { isSignedIn } from '../players/utils/player-names';
import { StatsService } from './stats.service';
import { refusal } from 'src/shared/utils/refusal';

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
    return await this.stats.range(query, drafts, isSignedIn(req));
  }

  // The charts of the player page: published games only, as on the page itself (S10.163)
  @Public()
  @Get('players/:id/games')
  @ApiQuery({ name: 'season', required: true, type: String, example: '2027' })
  @ApiBadRequestResponse({ description: 'Invalid id or season' })
  @Answers('PlayerSeasonGames')
  async playerGames(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(playerSeasonGamesQuerySchema))
    { season }: PlayerSeasonGamesQuery,
  ) {
    if (!/^[\da-f]{24}$/i.test(id))
      throw new BadRequestException(refusal('INVALID_ID'));
    return await this.stats.playerSeason(id.toLowerCase(), Number(season));
  }

  // The radar, the positions and colours, the opponents and allies of the player page (S10.58)
  @Public()
  @Get('players/:id/profile')
  @ApiQuery({ name: 'season', required: true, type: String, example: '2027' })
  @ApiBadRequestResponse({ description: 'Invalid id or season' })
  @Answers('PlayerProfile')
  async playerProfile(
    @Param('id') id: string,
    @Query(new ZodValidationPipe(playerProfileQuerySchema))
    { season }: PlayerProfileQuery,
  ) {
    if (!/^[\da-f]{24}$/i.test(id))
      throw new BadRequestException(refusal('INVALID_ID'));
    return await this.stats.playerProfile(
      id.toLowerCase(),
      season === 'all' ? null : Number(season),
    );
  }

  // Which draft wins more often, season by season: the page Seasons (S10.193)
  @Public()
  @Get('seasons')
  @Answers(['SeasonDrafts'])
  async seasons() {
    return await this.stats.seasons();
  }

  // Two players side by side: their games together, against each other and as captains (S10.59)
  @Public()
  @Get('compare')
  @ApiQuery({ name: 'a', required: true, type: String })
  @ApiQuery({ name: 'b', required: true, type: String })
  @ApiQuery({ name: 'season', required: true, type: String, example: '2027' })
  @ApiBadRequestResponse({ description: 'Invalid ids or season' })
  @Answers('PlayersCompare')
  async compare(
    @Query(new ZodValidationPipe(playersCompareQuerySchema))
    { a, b, season }: PlayersCompareQuery,
  ) {
    return await this.stats.compare(
      [a.toLowerCase(), b.toLowerCase()],
      season === 'all' ? null : Number(season),
    );
  }
}
