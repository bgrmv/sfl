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
  async latest(@Query('userId') userId?: string) {
    if (userId !== undefined && !UUID_PATTERN.test(userId)) {
      throw new BadRequestException('Invalid user id');
    }
    return await this.audit.latest(userId);
  }
}
