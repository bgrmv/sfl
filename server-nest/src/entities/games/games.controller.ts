import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UsePipes,
} from '@nestjs/common';
import {
  ApiHeader,
  ApiBody,
  ApiOkResponse,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { hasAtLeast, UPSET_MAX_EXPECTED, type QueueShow } from '@sfl/domain';
import { Can } from '../../shared/decorators/can.decorator';
import { PermissionsService } from '../permissions/permissions.service';

import {
  GAME_KINDS,
  gameAdditionsSchema,
  gameRevokeSchema,
  QUEUE_SHOWS,
  gameTodoInputSchema,
  gameTodoPatchSchema,
  gameTodoReplyInputSchema,
  openApiRef,
  type GameAdditions,
  type GameTodoInput,
  type GameTodoPatch,
  type GameTodoReplyInput,
} from '@sfl/schemas';
import { CALENDAR_LANGUAGES, calendarTexts } from '@sfl/domain';
import type { Request, Response } from 'express';
import { Public } from 'src/shared/decorators/public.decorator';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { SaveGameDTO, UpdateGameDTO } from './game.dto';
import { EnumGameStatus, IGame } from './game.schema';
import {
  DEFAULT_GAMES_LIMIT,
  GamesService,
  MAX_GAMES_LIMIT,
} from './games.service';
import { GamesCalendarService } from './games-calendar.service';
import { toIcs } from './games-ics';
import { publicGame } from './public-game';
import { refusal } from 'src/shared/utils/refusal';

/** Weeks in one portion of the queue of old games. */
const QUEUE_PORTION = 20;

const LISTED_KINDS = [...GAME_KINDS, 'all'] as const;
const isListedKind = (kind: string): kind is (typeof LISTED_KINDS)[number] =>
  (LISTED_KINDS as readonly string[]).includes(kind);

const ICS = 'text/calendar; charset=utf-8';
const icsContent = {
  'text/calendar': { schema: { type: 'string' as const } },
};

const CalendarLanguageQuery = () =>
  ApiQuery({
    name: 'lang',
    enum: CALENDAR_LANGUAGES,
    required: false,
    description:
      'The language of the names, chosen at the subscription (S10.206); none or unknown is English',
  });

const rolesOf = (req: Request): string[] =>
  (req as { user?: { roles?: string[] } }).user?.roles ?? [];

const accountOf = (req: Request): string =>
  String((req as { user?: { _id?: string } }).user?._id);

const plain = (game: object) =>
  ('toJSON' in game && typeof game.toJSON === 'function'
    ? game.toJSON()
    : game) as Record<string, unknown>;

@ApiTags('games')
@Controller('games')
export class GamesController {
  constructor(
    private readonly gamesService: GamesService,
    private readonly permissions: PermissionsService,
    private readonly calendar: GamesCalendarService,
  ) {}

  /**
   * The games as the answer carries them: with the names of the authors of the stories (S10.132).
   * The names are made from the ids of the accounts, so the public fields are picked after it.
   */
  private async shownAll(games: object[], privileged: boolean) {
    const named = await this.gamesService.withStoryAuthors(games.map(plain));
    return privileged ? named : named.map(publicGame);
  }

  private async shown(game: object | null, privileged: boolean) {
    if (!game) return game;
    return (await this.shownAll([game], privileged))[0];
  }

  /** Who checks games works with drafts; everybody else sees only published games (S10.35, S8.28). */
  private canSeeDrafts(req: Request): Promise<boolean> {
    return this.permissions.allows(rolesOf(req), 'games.confirm');
  }

  @Public()
  @Get()
  @ApiQuery({
    name: 'number',
    type: Number,
    required: false,
  })
  @ApiQuery({
    name: 'season',
    type: Number,
    required: false,
  })
  @ApiQuery({
    name: 'limit',
    type: Number,
    required: false,
    description: `The newest first: 1 to ${MAX_GAMES_LIMIT}, ${DEFAULT_GAMES_LIMIT} when no season is given`,
  })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  @ApiQuery({
    name: 'drafts',
    type: String,
    required: false,
    description: '`1`: the drafts too, for those who confirm games (S10.30)',
  })
  @ApiQuery({
    name: 'status',
    enum: [EnumGameStatus.Published],
    required: false,
    description:
      'Only the published games, for the staff too: the public list of games (S10.102)',
  })
  @ApiQuery({
    name: 'order',
    enum: ['asc', 'desc'],
    required: false,
    description:
      'By number: a season is oldest first by default, the whole list newest first',
  })
  @ApiQuery({
    name: 'kind',
    enum: LISTED_KINDS,
    required: false,
    description:
      '`league` by default; `friendly`: the games that count for nothing, `all`: both, by the day (S10.227)',
  })
  @ApiQuery({
    name: 'upsets',
    enum: ['1'],
    required: false,
    description: `\`1\`: only the unexpected wins, the forecast gave the winner ${UPSET_MAX_EXPECTED}% or less (S10.238)`,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Get all games records',
  })
  @Answers(['Game'])
  async find(
    @Query('number', new ParseIntPipe({ optional: true }))
    number?: number | undefined,
    @Query('season', new ParseIntPipe({ optional: true }))
    season?: number | undefined,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number | undefined,
    @Query('offset', new ParseIntPipe({ optional: true }))
    offset?: number | undefined,
    @Req() req?: Request,
    @Query('status') status?: string,
    @Query('order') order?: string,
    @Query('drafts') drafts?: string,
    @Query('kind') kind: string = 'league',
    @Query('upsets') upsets?: string,
  ) {
    if (
      (limit !== undefined && (limit < 1 || limit > MAX_GAMES_LIMIT)) ||
      (offset !== undefined && offset < 0)
    ) {
      throw new BadRequestException(
        `limit is from 1 to ${MAX_GAMES_LIMIT}, offset is not negative`,
      );
    }
    if (status !== undefined && status !== EnumGameStatus.Published) {
      throw new BadRequestException('status can only be published');
    }
    if (order !== undefined && order !== 'asc' && order !== 'desc') {
      throw new BadRequestException('order is asc or desc');
    }
    if (upsets !== undefined && upsets !== '1') {
      throw new BadRequestException('upsets can only be 1');
    }
    if (!isListedKind(kind)) {
      throw new BadRequestException(
        `kind is one of ${LISTED_KINDS.join(', ')}`,
      );
    }

    const privileged = await this.canSeeDrafts(req!);
    const games = await this.gamesService.find(
      {
        ...(number ? { number } : null),
        ...(season ? { season } : null),
        // The public list is the published games (S10.35), for the staff too when asked;
        // `drafts=1` adds the drafts and the games on review for the staff, a preview of the list (S10.30)
        ...(privileged && !status
          ? null
          : privileged && drafts === '1'
            ? {
                status: {
                  $in: [
                    EnumGameStatus.Published,
                    EnumGameStatus.Review,
                    EnumGameStatus.Draft,
                  ],
                } as unknown as EnumGameStatus,
              }
            : { status: EnumGameStatus.Published }),
      },
      {
        limit,
        offset,
        order: order as 'asc' | 'desc' | undefined,
        kind,
        upsets: upsets === '1',
      },
    );
    return this.shownAll(games, privileged);
  }

  // The captains face to face; the same answer for everybody (S10.149); before ':id'
  @Public()
  @Get('duel')
  @ApiQuery({ name: 'season', type: Number })
  @ApiQuery({ name: 'number', type: Number })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The captains of a published game or of a game still ahead by the games before it; `null` when there is nothing to tell',
  })
  @Answers('GameDuelAnswer')
  async duel(
    @Query('season', ParseIntPipe) season: number,
    @Query('number', ParseIntPipe) number: number,
  ) {
    return { duel: await this.gamesService.duel(season, number) };
  }

  // The weeks without a game and why; the same answer for everybody (S10.32); before ':id'
  @Public()
  @Get('skipped')
  @ApiQuery({ name: 'season', type: Number })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The skipped weeks of the season with the public reason, the oldest first',
  })
  @Answers(['SkippedWeek'])
  async skipped(@Query('season', ParseIntPipe) season: number) {
    return this.gamesService.skipped(season);
  }

  // The subscription of a calendar app (S10.185): it has no sign-in, so only what a visitor sees;
  // before ':id'
  @Public()
  @Get('calendar.ics')
  @CalendarLanguageQuery()
  @ApiOkResponse({
    description:
      'Every Saturday of the season as an iCalendar file (RFC 5545): played with the score, ahead, skipped with the public reason; 404 while guests do not see the Calendar page',
    content: icsContent,
  })
  async calendarFeed(
    @Res({ passthrough: true }) res: Response,
    @Query('lang') lang?: string,
  ) {
    const texts = calendarTexts(lang);
    const file = Buffer.from(toIcs(await this.calendar.all(texts), texts.name));
    // Not @Header: it would let a proxy keep the 404 of a closed feed for an hour too
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return new StreamableFile(file, {
      type: ICS,
      disposition: 'inline; filename="sfl-games.ics"',
    });
  }

  @Public()
  @Get('next.ics')
  @CalendarLanguageQuery()
  @Header('Cache-Control', 'no-cache')
  @ApiOkResponse({
    description:
      'The next game that is not skipped, one event of an iCalendar file; 404 when there is none or guests do not see the Calendar page',
    content: icsContent,
  })
  async nextGameFile(@Query('lang') lang?: string) {
    const texts = calendarTexts(lang);
    const next = await this.calendar.next(texts);
    if (!next) throw new NotFoundException(refusal('NO_GAME_AHEAD'));
    return new StreamableFile(Buffer.from(toIcs([next], texts.name)), {
      type: ICS,
      disposition: 'attachment; filename="sfl-next-game.ics"',
    });
  }

  // Saturdays in the past without a game (admin only by default); before ':id'
  @Can('games.missing')
  @Get('missing')
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The past Saturdays that wait for their game: the total and the numbers by season',
  })
  @Answers('MissingGames')
  async missing() {
    return this.gamesService.missing();
  }

  // The queue of old games (S10.40); the notes in it are private; before ':id'
  @Can('games.missing')
  @Get('queue')
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'How many past Saturdays wait, are in work and are done, by season, and the next one to process',
  })
  @Answers('ProcessQueue')
  async queue() {
    return this.gamesService.queueSummary();
  }

  @Can('games.missing')
  @Get('queue/weeks')
  @ApiQuery({ name: 'show', enum: QUEUE_SHOWS, required: false })
  @ApiQuery({ name: 'season', type: Number, required: false })
  @ApiQuery({
    name: 'limit',
    type: Number,
    required: false,
    description: `1 to ${MAX_GAMES_LIMIT}, ${QUEUE_PORTION} by default`,
  })
  @ApiQuery({ name: 'offset', type: Number, required: false })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'A portion of the queue, the newest week first, with the beginning of each note',
  })
  @Answers('QueueWeeks')
  async queueWeeks(
    @Query('show') show: string = 'waiting',
    @Query('season', new ParseIntPipe({ optional: true })) season?: number,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = QUEUE_PORTION,
    @Query('offset', new ParseIntPipe({ optional: true })) offset = 0,
  ) {
    if (!(QUEUE_SHOWS as readonly string[]).includes(show)) {
      throw new BadRequestException(`show is one of ${QUEUE_SHOWS.join(', ')}`);
    }
    if (limit < 1 || limit > MAX_GAMES_LIMIT || offset < 0) {
      throw new BadRequestException(
        `limit is from 1 to ${MAX_GAMES_LIMIT}, offset is not negative`,
      );
    }
    return this.gamesService.queueWeeks({
      show: show as QueueShow,
      season,
      limit,
      offset,
    });
  }

  // The games deleted before S10.156, there is no way to delete one now; before ':id'
  @Can('games.delete')
  @Get('deleted')
  @Answers(['Game'])
  async deleted() {
    return this.shownAll(await this.gamesService.findDeleted(), true);
  }

  @Public()
  @Get(':id')
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Get one game by id',
  })
  @Answers('Game')
  async findById(
    @Param('id')
    id: string,
    @Req() req: Request,
  ) {
    const privileged = await this.canSeeDrafts(req);
    const game = await this.gamesService.findById(id);
    // A deleted game and, for the public, a draft do not exist
    if (!game || (!privileged && game.status !== EnumGameStatus.Published)) {
      throw new NotFoundException(refusal('GAME_NOT_FOUND'));
    }
    return this.shown(game, privileged);
  }

  // The versions of a game and what changed since my last vote (S10.158); not public
  @Can('games.confirm', 'games.edit')
  @Get(':id/history')
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The versions of the game with their changes, and the changes since the last vote of the person who asks; no versions in a game not saved since the history began',
  })
  @Answers('GameHistory')
  async history(@Param('id', ObjectIdPipe) id: string, @Req() req: Request) {
    return await this.gamesService.history(id, accountOf(req));
  }

  @Can('games.edit')
  @Post()
  @ApiBody({ schema: openApiRef('GameInput') })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The record has been successfully created.',
  })
  @UsePipes(new ZodValidationPipe(SaveGameDTO))
  @Answers('Game')
  async save(@Body() game: IGame, @Req() req: Request) {
    return this.shown(
      await this.gamesService.create(game, accountOf(req)),
      true,
    );
  }

  @Can('games.edit')
  @Patch(':id')
  @ApiBody({ schema: openApiRef('GameUpdateInput') })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The record has been partially updated',
  })
  @ApiHeader({
    name: 'if-match',
    required: false,
    description: 'The version of the game the person saw; another one: 412',
  })
  @Answers('Game')
  async update(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(UpdateGameDTO)) game: IGame,
    @Req() req: Request,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.shown(
      await this.gamesService.update(id, game, {
        accountId: accountOf(req),
        ifMatch,
      }),
      true,
    );
  }

  @Can('games.edit')
  @Put(':id')
  @ApiBody({ schema: openApiRef('GameInput') })
  @ApiResponse({
    status: 200,
    description: 'The record has been successfully replaced',
  })
  @ApiHeader({
    name: 'if-match',
    required: false,
    description: 'The version of the game the person saw; another one: 412',
  })
  @Answers('Game')
  async replace(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(SaveGameDTO)) game: IGame,
    @Req() req: Request,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.shown(
      await this.gamesService.replace(id, game, {
        accountId: accountOf(req),
        ifMatch,
      }),
      true,
    );
  }

  // The story, the fans, the review and the note of a published game (S10.226): no votes, no revoke
  @Can('games.edit')
  @Patch(':id/additions')
  @ApiBody({ schema: openApiRef('GameAdditions') })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'The published game with the additions; its confirmations and statistics stay. 409 for a game that is not published',
  })
  @ApiHeader({
    name: 'if-match',
    required: false,
    description: 'The version of the game the person saw; another one: 412',
  })
  @Answers('Game')
  async updateAdditions(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(gameAdditionsSchema)) additions: GameAdditions,
    @Req() req: Request,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.shown(
      await this.gamesService.updateAdditions(id, additions, {
        accountId: accountOf(req),
        ifMatch,
      }),
      true,
    );
  }

  // The lease of a game (S10.54, ADR 0015): take or renew, release. Admin only by default.
  @Can('games.edit')
  @Post(':id/lock')
  @ApiResponse({
    status: HttpStatus.CREATED,
    description:
      'The game with the lease; 409 with the name of the editor if it is taken',
  })
  @Answers('Game')
  async lock(@Param('id', ObjectIdPipe) id: string, @Req() req: Request) {
    return this.shown(await this.gamesService.lock(id, accountOf(req)), true);
  }

  @Can('games.edit')
  @Delete(':id/lock')
  @Answers(null)
  async unlock(@Param('id', ObjectIdPipe) id: string, @Req() req: Request) {
    return await this.gamesService.unlock(id, accountOf(req));
  }

  // The to-do list of a game (S10.99): who fills or checks games writes, replies and closes the
  // own items (S10.157); not public
  @Can('games.edit', 'games.confirm')
  @Post(':id/todos')
  @ApiBody({ schema: openApiRef('GameTodoInput') })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The game with the new open item of its to-do list',
  })
  @Answers('Game')
  async addTodo(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(gameTodoInputSchema)) body: GameTodoInput,
    @Req() req: Request,
  ) {
    return this.shown(
      await this.gamesService.addTodo(id, accountOf(req), body),
      true,
    );
  }

  @Can('games.edit', 'games.confirm')
  @Post(':id/todos/:todoId/replies')
  @ApiBody({ schema: openApiRef('GameTodoReplyInput') })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The game with the reply under the open item; 409 if closed',
  })
  @Answers('Game')
  async replyTodo(
    @Param('id', ObjectIdPipe) id: string,
    @Param('todoId') todoId: string,
    @Body(new ZodValidationPipe(gameTodoReplyInputSchema))
    body: GameTodoReplyInput,
    @Req() req: Request,
  ) {
    return this.shown(
      await this.gamesService.replyTodo(id, todoId, accountOf(req), body),
      true,
    );
  }

  @Can('games.edit', 'games.confirm')
  @Patch(':id/todos/:todoId')
  @ApiBody({ schema: openApiRef('GameTodoPatch') })
  @ApiResponse({
    status: HttpStatus.OK,
    description:
      'Its author closes the item, opens it again or changes the words (403 for others); the admin closes or opens it with a reason (400 without)',
  })
  @Answers('Game')
  async patchTodo(
    @Param('id', ObjectIdPipe) id: string,
    @Param('todoId') todoId: string,
    @Body(new ZodValidationPipe(gameTodoPatchSchema)) body: GameTodoPatch,
    @Req() req: Request,
  ) {
    return this.shown(
      await this.gamesService.patchTodo(
        id,
        todoId,
        {
          accountId: accountOf(req),
          isAdmin: hasAtLeast(rolesOf(req), 'ADMIN'),
        },
        body,
      ),
      true,
    );
  }

  // The confirmation of a draft: two different people publish it (S10.35, GLOSSARY)
  @Can('games.confirm')
  @Post(':id/confirm')
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The game with the confirmation; the second one publishes it',
  })
  @ApiHeader({
    name: 'if-match',
    required: false,
    description: 'The version of the game the person saw; another one: 412',
  })
  @Answers('Game')
  async confirm(
    @Param('id', ObjectIdPipe) id: string,
    @Req() req: Request,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.shown(
      await this.gamesService.confirm(id, accountOf(req), ifMatch),
      true,
    );
  }

  @Can('games.confirm')
  @Delete(':id/confirm')
  @Answers('Game')
  async unconfirm(@Param('id', ObjectIdPipe) id: string, @Req() req: Request) {
    return this.shown(
      await this.gamesService.unconfirm(id, accountOf(req)),
      true,
    );
  }

  // Admin only by default: the publication goes back to a draft, the reason is kept
  @Can('games.confirm')
  @Post(':id/revoke')
  @ApiBody({ schema: openApiRef('GameRevoke') })
  @Answers('Game')
  async revoke(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(gameRevokeSchema))
    { reason }: { reason: string },
    @Req() req: Request,
  ) {
    return this.shown(
      await this.gamesService.revoke(id, accountOf(req), reason),
      true,
    );
  }

  @Can('games.delete')
  @Post(':id/restore')
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The deleted game as a draft; two confirmations publish it',
  })
  @Answers('Game')
  async restore(@Param('id', ObjectIdPipe) id: string) {
    return this.shown(await this.gamesService.restore(id), true);
  }
}
