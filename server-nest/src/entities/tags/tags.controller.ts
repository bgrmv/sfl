import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import {
  openApiRef,
  tagInputSchema,
  tagListInputSchema,
  tagMergeSchema,
  tagPatchSchema,
} from '@sfl/schemas';
import type { TagInput, TagListInput, TagMerge, TagPatch } from '@sfl/schemas';
import type { Request } from 'express';

import { Can } from 'src/shared/decorators/can.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { PermissionsService } from '../permissions/permissions.service';
import { isSignedIn } from '../players/utils/player-names';
import { TagsService } from './tags.service';

const rolesOf = (req: Request): string[] =>
  (req as { user?: { roles?: string[] } }).user?.roles ?? [];

const TAGS = { schema: { type: 'array', items: openApiRef('Tag') } } as const;

@ApiTags('tags')
@Controller()
export class TagsController {
  constructor(
    private readonly tags: TagsService,
    private readonly permissions: PermissionsService,
  ) {}

  private keepsTags(req: Request) {
    return this.permissions.allows(rolesOf(req), 'tags.manage');
  }

  // A visitor gets the tags of what is published; who keeps tags gets every one with full counts
  @Public()
  @Get('tags')
  @ApiOkResponse(TAGS)
  async list(@Req() req: Request) {
    return await this.tags.list(await this.keepsTags(req));
  }

  @Public()
  @Get('tags/:slug')
  @ApiOkResponse({ schema: openApiRef('TagPage') })
  async page(@Req() req: Request, @Param('slug') slug: string) {
    return await this.tags.page(slug, isSignedIn(req));
  }

  @Can('tags.manage')
  @Post('tags')
  @ApiBody({ schema: openApiRef('TagInput') })
  @Answers('Tag')
  async create(@Body(new ZodValidationPipe(tagInputSchema)) input: TagInput) {
    return await this.tags.create(input);
  }

  @Can('tags.manage')
  @Patch('tags/:id')
  @ApiBody({ schema: openApiRef('TagPatch') })
  @Answers('Tag')
  async update(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(tagPatchSchema)) patch: TagPatch,
  ) {
    return await this.tags.update(id, patch);
  }

  @Can('tags.manage')
  @Delete('tags/:id')
  @Answers(null)
  async delete(@Param('id', ObjectIdPipe) id: string) {
    return await this.tags.delete(id);
  }

  @Can('tags.manage')
  @Post('tags/:id/merge')
  @ApiBody({ schema: openApiRef('TagMerge') })
  @Answers('Tag')
  async merge(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(tagMergeSchema)) { into }: TagMerge,
  ) {
    return await this.tags.merge(id, into);
  }

  // Not a change of the game: its version, lease and confirmations stay (like the to-do list)
  @Can('tags.manage')
  @Put('games/:id/tags')
  @ApiBody({ schema: openApiRef('TagListInput') })
  @ApiOkResponse(TAGS)
  async ofGame(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(tagListInputSchema)) { labels }: TagListInput,
  ) {
    return await this.tags.put('games', id, labels);
  }

  @Can('tags.manage')
  @Put('players/:id/tags')
  @ApiBody({ schema: openApiRef('TagListInput') })
  @ApiOkResponse(TAGS)
  async ofPlayer(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(tagListInputSchema)) { labels }: TagListInput,
  ) {
    return await this.tags.put('players', id, labels);
  }

  @Can('tags.manage')
  @Put('media/:id/tags')
  @ApiBody({ schema: openApiRef('TagListInput') })
  @ApiOkResponse(TAGS)
  async ofMedia(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(tagListInputSchema)) { labels }: TagListInput,
  ) {
    return await this.tags.put('media', id, labels);
  }
}
