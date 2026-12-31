import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  ForbiddenException,
  Get,
  HttpException,
  Header,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  FileFieldsInterceptor,
  FileInterceptor,
} from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  MEDIA_MAX_BYTES,
  MOTION_MAX_BYTES,
  VIDEO_MAX_BYTES,
  mediaBulkSchema,
  mediaInputSchema,
  mediaOrderSchema,
  mediaPatchSchema,
  openApiRef,
  youtubeInputSchema,
} from '@sfl/schemas';
import type {
  MediaBulkInput,
  MediaInput,
  MediaOrderInput,
  MediaPatch,
  YoutubeInput,
} from '@sfl/schemas';
import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { z } from 'zod';

import { Can } from 'src/shared/decorators/can.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { formFields, list, number, orNull } from 'src/shared/utils/form-fields';
import { PermissionsService } from '../permissions/permissions.service';
import { TagsService } from '../tags/tags.service';
import { EraseIncoming, type IncomingFiles } from './incoming';
import {
  type MediaAlbumsQuery,
  mediaAlbumsQuerySchema,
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
/** The file of a record never changes; what a key opened is not for caches on the way. */
const cacheFor = (byKey: boolean) =>
  byKey ? 'private, max-age=3600' : 'public, max-age=31536000, immutable';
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
      // A photo is read whole: it stays in memory, the folder is for videos
      dest: '',
      limits: { fileSize: MEDIA_MAX_BYTES, files: 1 },
    }),
  )
  @Answers('Media')
  async create(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodValidationPipe(uploadFields)) input: MediaInput,
  ) {
    return await this.media.upload(file?.buffer, input, file?.originalname);
  }

  // `cover` is the picture of the video, `motion` its moving preview: the script makes all three
  @Can('media.manage')
  @Post('video')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description:
            'MP4 of H.264 and AAC or WebM of VP9 and Opus, up to 250 MB and 1280 px',
        },
        cover: { type: 'string', format: 'binary' },
        motion: {
          type: 'string',
          format: 'binary',
          description: 'Animated WebP, up to 2 MB and 640 px (S15.22)',
        },
        caption: { type: 'string', maxLength: 200 },
        gameId: { type: 'string' },
        season: { type: 'integer' },
        playerIds: { type: 'string', description: 'Ids by commas' },
        status: { type: 'string', enum: ['published', 'hidden'] },
      },
    },
  })
  @UseInterceptors(
    EraseIncoming,
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
        { name: 'motion', maxCount: 1 },
      ],
      { limits: { fileSize: VIDEO_MAX_BYTES } },
    ),
  )
  @Answers('Media')
  async video(
    @UploadedFiles() files: IncomingFiles | undefined,
    @Body(new ZodValidationPipe(uploadFields)) input: MediaInput,
  ) {
    return await this.media.addVideo(
      {
        video: files?.file?.[0],
        picture: files?.cover?.[0],
        motion: files?.motion?.[0],
      },
      input,
    );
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
  @ApiQuery({
    name: 'gameNumber',
    required: false,
    type: Number,
    description: 'The number of a game: of `season`, or of any season',
  })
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
    name: 'from',
    required: false,
    type: String,
    description: 'The day of the game, else of the photo: `2026-07-12`',
  })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({
    name: 'undated',
    required: false,
    type: Boolean,
    description: 'Without a known day',
  })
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
  @ApiQuery({
    name: 'drafts',
    required: false,
    enum: ['1'],
    description: 'Of the drafts too; nothing more without `media.manage`',
  })
  @ApiOkResponse({ schema: openApiRef('MediaCovers') })
  async covers(
    @Req() req: Request,
    @Query(new ZodValidationPipe(mediaCoversQuerySchema))
    { gameIds, drafts }: MediaCoversQuery,
  ) {
    const staff =
      !!drafts && (await this.permissions.allows(rolesOf(req), 'media.manage'));
    return await this.media.covers(gameIds, staff);
  }

  // The whole archive by games, for who keeps it: a visitor has the album (S15.32)
  @Can('media.manage')
  @Get('albums')
  @ApiQuery({ name: 'gameId', required: false, type: String })
  @ApiQuery({ name: 'gameNumber', required: false, type: Number })
  @ApiQuery({
    name: 'noGame',
    required: false,
    type: Boolean,
    description: '`true`: without a game, `false`: only of games',
  })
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
  @ApiQuery({ name: 'status', required: false, enum: ['published', 'hidden'] })
  @ApiQuery({ name: 'untagged', required: false, type: Boolean })
  @ApiQuery({
    name: 'from',
    required: false,
    type: String,
    description: 'The day of the game, else of the photo: `2026-07-12`',
  })
  @ApiQuery({ name: 'to', required: false, type: String })
  @ApiQuery({
    name: 'undated',
    required: false,
    type: Boolean,
    description: 'Without a known day',
  })
  @ApiQuery({ name: 'sort', required: false, enum: ['new', 'old', 'added'] })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: '1 to 50 albums, 20 by default',
  })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiOkResponse({ schema: openApiRef('MediaAlbums') })
  async albums(
    @Query(new ZodValidationPipe(mediaAlbumsQuerySchema))
    query: MediaAlbumsQuery,
  ) {
    return await this.media.albums(query);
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
    res.setHeader('Cache-Control', cacheFor(byKey));
    return new StreamableFile(stream, { type: 'image/webp' });
  }

  // The moving preview of a video, or a GIF: a picture for <img>, as the copies are (S15.22)
  @Public()
  @Get(':id/motion')
  @ApiQuery({
    name: 'key',
    required: false,
    type: String,
    description: '`key` of the record: opens one that is not public',
  })
  @Header('X-Content-Type-Options', 'nosniff')
  @ApiOkResponse({
    description: 'Some seconds of the video as an animated picture',
    content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
  })
  async motion(
    @Param('id', ObjectIdPipe) id: string,
    @Query('key') key: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, byKey } = await this.media.openMotion(
      id,
      typeof key === 'string' ? key : undefined,
    );
    res.setHeader('Cache-Control', cacheFor(byKey));
    return new StreamableFile(stream, { type: 'image/webp' });
  }

  // For a video that came without it: the browser of the moderator makes it from the file (S15.28)
  @Can('media.manage')
  @Post(':id/motion')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['motion'],
      properties: {
        motion: {
          type: 'string',
          format: 'binary',
          description: 'Animated WebP, up to 2 MB and 640 px',
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('motion', {
      dest: '',
      limits: { fileSize: MOTION_MAX_BYTES, files: 1 },
    }),
  )
  @Answers('Media')
  async addMotion(
    @Param('id', ObjectIdPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return await this.media.addMotion(id, file?.buffer);
  }

  // By parts: without `Range` an iPhone does not play a video and nothing can be rewound (S15.20)
  @Public()
  @Get(':id/video')
  @ApiQuery({
    name: 'key',
    required: false,
    type: String,
    description: '`key` of the record: opens a video that is not public',
  })
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Accept-Ranges', 'bytes')
  @ApiOkResponse({
    description: 'The video; 206 with the part named by `Range`',
    content: {
      'video/mp4': { schema: { type: 'string', format: 'binary' } },
      'video/webm': { schema: { type: 'string', format: 'binary' } },
    },
  })
  async watch(
    @Param('id', ObjectIdPipe) id: string,
    @Query('key') key: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { path, type, size, byKey } = await this.media.videoFile(
      id,
      typeof key === 'string' ? key : undefined,
    );
    const asked = req.range(size, { combine: true });
    if (asked === -1) {
      res.setHeader('Content-Range', `bytes */${size}`);
      throw new HttpException(
        'There is no such part of the video',
        HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
      );
    }
    // Something else than bytes, or many parts at once: the whole file, as RFC 9110 lets
    const part =
      Array.isArray(asked) && asked.type === 'bytes' && asked.length === 1
        ? asked[0]
        : null;
    const { start, end } = part ?? { start: 0, end: size - 1 };
    if (part) {
      res.status(HttpStatus.PARTIAL_CONTENT);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    res.setHeader('Cache-Control', cacheFor(byKey));
    return new StreamableFile(createReadStream(path, { start, end }), {
      type,
      length: end - start + 1,
      // A save of the browser takes this name
      disposition: `inline; filename="sfl-${id}.${type.split('/')[1]}"`,
    });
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
  @Put('order')
  @ApiBody({ schema: openApiRef('MediaOrder') })
  @ApiOkResponse({ schema: { type: 'array', items: openApiRef('Media') } })
  async order(
    @Body(new ZodValidationPipe(mediaOrderSchema)) input: MediaOrderInput,
  ) {
    return await this.media.order(input);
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
