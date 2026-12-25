import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  NOTIFICATION_FOLDERS,
  notificationReadAllSchema,
  openApiRef,
  type NotificationFolder,
  type NotificationReadAll,
} from '@sfl/schemas';
import type { Request } from 'express';
import { Answers } from 'src/shared/decorators/answers.decorator';
import { Roles } from 'src/shared/decorators/roles.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';
import {
  NOTIFICATIONS_LIMIT,
  NOTIFICATIONS_MAX,
  NotificationsService,
  type Reader,
} from './notifications.service';

const readerOf = (req: Request): Reader => {
  const { user } = req as unknown as {
    user: { _id: unknown; roles?: string[] };
  };
  return { accountId: String(user._id), roles: user.roles ?? [] };
};

/** The notifications of the signed-in person (S10.159): only ever the caller's own. */
@ApiTags('notifications')
@Roles()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiQuery({ name: 'folder', enum: NOTIFICATION_FOLDERS, required: false })
  @ApiQuery({
    name: 'limit',
    type: Number,
    required: false,
    description: `1 to ${NOTIFICATIONS_MAX}, ${NOTIFICATIONS_LIMIT} by default`,
  })
  @ApiQuery({
    name: 'before',
    type: String,
    required: false,
    description: 'The `next` of the portion before',
  })
  @Answers('NotificationPage')
  async list(
    @Req() req: Request,
    @Query('folder') folder?: string,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('before') before?: string,
  ) {
    if (
      folder !== undefined &&
      !NOTIFICATION_FOLDERS.includes(folder as NotificationFolder)
    ) {
      throw new BadRequestException('Unknown folder');
    }
    if (limit !== undefined && (limit < 1 || limit > NOTIFICATIONS_MAX)) {
      throw new BadRequestException(`limit is from 1 to ${NOTIFICATIONS_MAX}`);
    }
    return await this.notifications.list(readerOf(req), {
      folder: folder as NotificationFolder | undefined,
      limit,
      before,
    });
  }

  @Get('counts')
  @Answers('NotificationCounts')
  async counts(@Req() req: Request) {
    return await this.notifications.counts(readerOf(req));
  }

  @Post('read')
  @ApiBody({ schema: openApiRef('NotificationReadAll') })
  @Answers('NotificationCounts')
  async readAll(
    @Req() req: Request,
    @Body(new ZodValidationPipe(notificationReadAllSchema))
    body: NotificationReadAll,
  ) {
    return await this.notifications.readAll(readerOf(req), body);
  }

  @Post(':id/read')
  @Answers('NotificationCounts')
  async read(@Req() req: Request, @Param('id', ObjectIdPipe) id: string) {
    return await this.notifications.read(readerOf(req), id);
  }
}
