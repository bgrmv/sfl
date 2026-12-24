import { Answers } from 'src/shared/decorators/answers.decorator';
import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { Can } from '../../shared/decorators/can.decorator';

import { UUID_PATTERN } from '../users/users.controller';
import { AuditService } from './audit.service';

@ApiTags('audit')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  // Admin only by default
  @Can('audit.read')
  @Get()
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Only the actions of this account (the History of a profile)',
  })
  @Answers({
    type: 'array',
    items: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        actor: { type: 'string' },
        method: { type: 'string' },
        route: { type: 'string' },
        status: { type: 'integer' },
        at: { type: 'string', format: 'date-time' },
      },
    },
  })
  async latest(@Query('userId') userId?: string) {
    if (userId !== undefined && !UUID_PATTERN.test(userId)) {
      throw new BadRequestException('Invalid user id');
    }
    return await this.audit.latest(userId);
  }
}
