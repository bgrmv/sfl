import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBody, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  commentInputSchema,
  commentModerationSchema,
  openApiRef,
} from '@sfl/schemas';
import type { CommentInput, CommentModeration } from '@sfl/schemas';
import { Can } from '../../shared/decorators/can.decorator';
import { Roles } from '../../shared/decorators/roles.decorator';

import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { CommentsService } from './comments.service';

@ApiTags('comments')
@Controller('comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  // Any signed-in person (S10.92); a blocked one is refused by the auth guard,
  // the rate per address is limited by the `comment-ip` throttler
  @Roles()
  @Post()
  @ApiBody({ schema: openApiRef('CommentInput') })
  @Answers('Comment')
  async create(
    @Req() req: Request,
    @Body(new ZodValidationPipe(commentInputSchema)) input: CommentInput,
  ) {
    return await this.comments.create(input, String((req as any).user._id));
  }

  @Public()
  @Get()
  @ApiQuery({ name: 'gameId', required: true, type: String })
  @ApiOkResponse({ schema: { type: 'array', items: openApiRef('Comment') } })
  async find(@Query('gameId') gameId?: string) {
    if (!gameId || !/^[0-9a-f]{24}$/i.test(gameId)) {
      throw new BadRequestException('gameId is required');
    }
    return await this.comments.findApproved(gameId);
  }

  // Admins and moderators: the queue of comments to review (declared before ':id', S10.35)
  @Can('comments.moderate')
  @Get('queue')
  @ApiOkResponse({
    schema: { type: 'array', items: openApiRef('CommentInQueue') },
  })
  async queue() {
    return await this.comments.queue();
  }

  @Can('comments.moderate')
  @Patch(':id')
  @ApiBody({ schema: openApiRef('CommentModeration') })
  @Answers('Comment')
  async moderate(
    @Req() req: Request,
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(commentModerationSchema))
    input: CommentModeration,
  ) {
    return await this.comments.moderate(
      id,
      input,
      String((req as any).user._id),
    );
  }

  @Can('comments.moderate')
  @Delete(':id')
  @Answers(null)
  async delete(@Param('id', ObjectIdPipe) id: string) {
    return await this.comments.delete(id);
  }
}
