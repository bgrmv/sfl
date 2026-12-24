import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { avatarInputSchema, MEDIA_MAX_BYTES } from '@sfl/schemas';
import type { AvatarInput } from '@sfl/schemas';
import type { Request } from 'express';

import { Can } from 'src/shared/decorators/can.decorator';
import { Public } from 'src/shared/decorators/public.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import { formFields, json } from 'src/shared/utils/form-fields';
import { AvatarsService } from './avatars.service';

const FIELDS = new ZodValidationPipe(
  formFields(avatarInputSchema, { crop: json }),
);

const file = () =>
  UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MEDIA_MAX_BYTES, files: 1 },
    }),
  );
const body = (own: boolean) =>
  ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        crop: {
          type: 'string',
          description:
            'JSON `{ x, y, size }`: shares of the width, the height and the short side; the middle without it',
        },
        ...(own ? {} : { mediaId: { type: 'string' } }),
      },
    },
  });
const idOf = (req: Request) => (req as any).user._id as string;

@ApiTags('avatars')
@Controller()
export class AvatarsController {
  constructor(private readonly avatars: AvatarsService) {}

  // A new photo has a new address, so a copy may be kept for ever
  @Public()
  @Get('avatars/:key/:size')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @ApiOkResponse({
    description: 'The picture',
    content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } },
  })
  async open(
    @Param('key') key: string,
    @Param('size', ParseIntPipe) size: number,
  ) {
    return new StreamableFile(await this.avatars.open(key, size), {
      type: 'image/webp',
    });
  }

  @Can('players.edit')
  @Post('players/:id/photo')
  @ApiConsumes('multipart/form-data')
  @body(false)
  @file()
  @Answers({ type: 'object', properties: { photo: { type: 'string' } } })
  async setPhoto(
    @Param('id', ObjectIdPipe) id: string,
    @UploadedFile() upload: Express.Multer.File | undefined,
    @Body(FIELDS) { crop, mediaId }: AvatarInput,
  ) {
    return await this.avatars.setPhoto(
      id,
      { content: upload?.buffer, mediaId },
      crop,
    );
  }

  @Can('players.edit')
  @Delete('players/:id/photo')
  @Answers({
    type: 'object',
    properties: { photo: { type: 'string', nullable: true } },
  })
  async removePhoto(@Param('id', ObjectIdPipe) id: string) {
    return await this.avatars.removePhoto(id);
  }

  @Roles() // any signed-in user, the own photo
  @Post('me/avatar')
  @ApiConsumes('multipart/form-data')
  @body(true)
  @file()
  @Answers({ type: 'object', properties: { avatar: { type: 'string' } } })
  async setOwn(
    @Req() req: Request,
    @UploadedFile() upload: Express.Multer.File | undefined,
    @Body(FIELDS) { crop }: AvatarInput,
  ) {
    return await this.avatars.setOwn(idOf(req), upload?.buffer, crop);
  }

  @Roles()
  @Post('me/avatar/google')
  @Answers({ type: 'object', properties: { avatar: { type: 'string' } } })
  async takeGoogle(@Req() req: Request) {
    return await this.avatars.takeGoogle(idOf(req));
  }

  @Roles()
  @Delete('me/avatar')
  @Answers({
    type: 'object',
    properties: { avatar: { type: 'string', nullable: true } },
  })
  async removeOwn(@Req() req: Request) {
    return await this.avatars.removeOwn(idOf(req));
  }
}
