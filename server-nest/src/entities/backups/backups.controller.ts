import {
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { createReadStream } from 'node:fs';

import { Answers } from 'src/shared/decorators/answers.decorator';
import { Can } from 'src/shared/decorators/can.decorator';
import { AuditService } from '../audit/audit.service';
import { BackupsService, DumpRunningError } from './backups.service';

@ApiTags('backups')
@Controller('backups')
@Can('backups.manage')
export class BackupsController {
  constructor(
    private readonly backups: BackupsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @Answers('BackupStatus')
  @ApiOkResponse({ description: 'The state and the dumps, the newest first' })
  status() {
    return this.backups.status();
  }

  // The dump goes on after the answer: the page asks `GET /backups` until it ends
  @Post()
  @HttpCode(202)
  @Answers(null)
  @ApiAcceptedResponse({ description: 'A dump has started' })
  @ApiConflictResponse({ description: 'A dump is running already' })
  async create() {
    try {
      await this.backups.start('manual');
    } catch (error) {
      if (error instanceof DumpRunningError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  @Get(':name/file')
  @Answers({ type: 'string', format: 'binary' })
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ description: 'The encrypted archive' })
  @ApiNotFoundResponse({ description: 'No such dump in the list' })
  async download(
    @Param('name') name: string,
    @Req() req: Request & { user: { _id: string } },
  ) {
    const file = await this.backups.file(name);
    if (!file) throw new NotFoundException();
    // The log of actions writes only changes on its own, and a copy of the database leaves here
    await this.audit.record({
      userId: req.user._id,
      method: 'GET',
      route: '/rest/backups/:name/file',
      status: 200,
    });
    return new StreamableFile(createReadStream(file.path), {
      type: 'application/octet-stream',
      disposition: `attachment; filename="${name}"`,
      length: file.size,
    });
  }
}
