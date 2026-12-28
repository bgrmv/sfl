import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  ForbiddenException,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  MEDIA_MAX_BYTES,
  mediaBulkSchema,
  mediaInputSchema,
  mediaPatchSchema,
  openApiRef,
  youtubeInputSchema,
} from '@sfl/schemas';
import type {
  MediaBulkInput,
  MediaInput,
  MediaPatch,
  YoutubeInput,
} from '@sfl/schemas';
import type { Request, Response } from 'express';
import { z } from 'zod';

import { Can } from 'src/shared/decorators/can.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { formFields, list, number, orNull } from 'src/shared/utils/form-fields';
import { PermissionsService } from '../permissions/permissions.service';
import { TagsService } from '../tags/tags.service';
import {
  mediaCoversQuerySchema,
  type MediaCoversQuery,
  mediaQuerySchema,
  type MediaQuery,
} from './media.query';
import { MediaService } from './media.service';

const uploadFields = formFields(mediaInputSchema, {
  gameId: orNull,
  season: number,
  playerIds: list,
});
// `.strict()`: a typo in a key is a 400, not a silent dry run
const checkBody = z
  .object({ apply: z.boolean().default(false) })
  .strict()
  .prefault({});
type CheckBody = z.output<typeof checkBody>;
const rolesOf = (req: Request): string[] =>
  (req as { user?: { roles?: string[] } }).user?.roles ?? [];

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly tags: TagsService,
    private readonly permissions: PermissionsService,
  ) {}

  // The fields come with the file, as strings: an empty string means "none"
  @Can('media.manage')
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        caption: { type: 'string', maxLength: 200 },
        gameId: { type: 'string' },
        season: { type: 'integer' },
        playerIds: { type: 'string', description: 'Ids by commas' },
        status: { type: 'string', enum: ['published', 'hidden'] },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MEDIA_MAX_BYTES, files: 1 },
    }),
  )
  @Answers('Media')
  async create(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodValidationPipe(uploadFields)) input: MediaInput,
  ) {
    return await this.media.upload(file?.buffer, input);
  }

  @Can('media.manage')
  @Post('youtube')
  @ApiBody({ schema: openApiRef('YoutubeInput') })
  @Answers('Media')
  async youtube(
    @Body(new ZodValidationPipe(youtubeInputSchema)) input: YoutubeInput,
  ) {
    return await this.media.addYoutube(input);
  }

  @Public()
  @Get()
  @ApiQuery({ name: 'gameId', required: false, type: String })
  @ApiQuery({ name: 'noGame', required: false, type: Boolean })
  @ApiQuery({
    name: 'season',
    required: false,
    type: String,
    description: 'The end year, or `unknown`',
  })
  @ApiQuery({ name: 'playerIds', required: false, type: String })
  @ApiQuery({ name: 'tagIds', required: false, type: String })
  @ApiQuery({ name: 'match', required: false, enum: ['all', 'any'] })
  @ApiQuery({ name: 'kind', required: false, enum: ['photo', 'video'] })
  @ApiQuery({ name: 'sort', required: false, enum: ['new', 'old'] })
  @ApiQuery({
    name: 'all',
    required: false,
    type: Boolean,
    description: 'Hidden ones too: 403 without `media.manage`',
  })
  @ApiQuery({ name: 'status', required: false, enum: ['published', 'hidden'] })
  @ApiQuery({ name: 'untagged', required: false, type: Boolean })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: '1 to 200, 60 by default',
  })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiOkResponse({ schema: { type: 'array', items: openApiRef('Media') } })
  async find(
    @Req() req: Request,
    @Query(new ZodValidationPipe(mediaQuerySchema)) query: MediaQuery,
  ) {
    if (
      query.all &&
      !(await this.permissions.allows(rolesOf(req), 'media.manage'))
    ) {
      throw new ForbiddenException();
    }
    return await this.media.find(query, query.all);
  }

  @Public()
  @Get('folders')
  @ApiOkResponse({ schema: openApiRef('MediaFolders') })
  async folders() {
    return await this.media.folders();
  }

  @Public()
  @Get('covers')
  @ApiQuery({
    name: 'gameIds',
    type: String,
    description: 'Up to 60 ids by commas',
  })
  @ApiOkResponse({ schema: openApiRef('MediaCovers') })
  async covers(
    @Query(new ZodValidationPipe(mediaCoversQuerySchema))
    { gameIds }: MediaCoversQuery,
  ) {
    return await this.media.covers(gameIds);
  }

  @Can('media.manage')
  @Get('summary')
  @ApiOkResponse({ schema: openApiRef('MediaSummary') })
  async summary() {
    return await this.media.summary();
  }

  // S15.12. Dry run by default; erases files only with `apply: true`. The right of migrations: ADMIN
  @Can('migrations.run')
  @Post('check')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { apply: { type: 'boolean', default: false } },
    },
  })
  @ApiOkResponse({
    description:
      'The files without a record, the records without a file, how many files were erased',
  })
  @Answers({ type: 'object', additionalProperties: true })
  async check(@Body(new ZodValidationPipe(checkBody)) body: CheckBody) {
    return await this.media.check(body);
  }

  // Raw bytes, not `{ ok, data }`: the page puts the address into <img src>
  @Public()
  @Get(':id/file')
  @ApiQuery({
    name: 'size',
    required: false,
    type: Number,
    description: 'The long side: 320, 640, 1280 or 2560 (default 1280)',
  })
  @ApiQuery({
    name: 'key',
    required: false,
    type: String,
    description: '`key` of the record: opens a photo that is not public',
  })
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOkResponse({
    description: 'The picture',
    content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
  })
  async file(
    @Param('id', ObjectIdPipe) id: string,
    @Query('size', new DefaultValuePipe(1280), ParseIntPipe) size: number,
    @Query('key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, byKey } = await this.media.openFile(
      id,
      size,
      typeof key === 'string' ? key : undefined,
    );
    res.setHeader(
      'Cache-Control',
      byKey ? 'private, max-age=3600' : 'public, max-age=31536000, immutable',
    );
    return new StreamableFile(stream, { type: 'image/webp' });
  }

  // Not by the `key` of the address, which can be passed on: only with the right itself (S15.14)
  @Can('media.manage')
  @Get(':id/original')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({
    description: 'The uploaded file as it was',
    content: { 'image/*': { schema: { type: 'string', format: 'binary' } } },
  })
  async original(@Param('id', ObjectIdPipe) id: string) {
    const { stream, type, name } = await this.media.openOriginal(id);
    return new StreamableFile(stream, {
      type,
      disposition: `attachment; filename="${name}"`,
    });
  }

  @Can('media.manage')
  @Patch('bulk')
  @ApiBody({ schema: openApiRef('MediaBulk') })
  @ApiOkResponse({ schema: { type: 'array', items: openApiRef('Media') } })
  async bulk(
    @Req() req: Request,
    @Body(new ZodValidationPipe(mediaBulkSchema)) input: MediaBulkInput,
  ) {
    const { addTags, ...rest } = input;
    if (addTags?.length) {
      // A new name makes a new tag, and that is a right of its own
      if (!(await this.permissions.allows(rolesOf(req), 'tags.manage'))) {
        throw new ForbiddenException();
      }
      await this.tags.addToMedia(input.ids, addTags);
    }
    await this.media.bulk(rest);
    return await this.media.byIds(input.ids);
  }

  @Can('media.manage')
  @Patch(':id')
  @ApiBody({ schema: openApiRef('MediaPatch') })
  @Answers('Media')
  async update(
    @Param('id', ObjectIdPipe) id: string,
    @Body(new ZodValidationPipe(mediaPatchSchema)) input: MediaPatch,
  ) {
    return await this.media.update(id, input);
  }

  @Can('media.manage')
  @Delete(':id')
  @Answers(null)
  async delete(@Param('id', ObjectIdPipe) id: string) {
    return await this.media.delete(id);
  }
}
