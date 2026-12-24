import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { openApiRef, SERVER_RANGES } from '@sfl/schemas';
import type { ServerRange } from '@sfl/schemas';
import { z } from 'zod';

import { Can } from 'src/shared/decorators/can.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { ServerLoadService } from './server-load.service';

@ApiTags('server')
@Controller('server')
export class ServerLoadController {
  constructor(private readonly load: ServerLoadService) {}

  @Can('server.read')
  @ApiOkResponse({ schema: openApiRef('ServerStatus') })
  @Get('status')
  status() {
    return this.load.status();
  }

  @Can('server.read')
  @ApiQuery({ name: 'range', required: false, enum: [...SERVER_RANGES] })
  @ApiOkResponse({ schema: openApiRef('ServerHistory') })
  @Get('history')
  history(
    @Query('range', new ZodValidationPipe(z.enum(SERVER_RANGES).default('day')))
    range: ServerRange,
  ) {
    return this.load.history(range);
  }
}
