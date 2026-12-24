import { Answers } from 'src/shared/decorators/answers.decorator';
import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { openApiRef, permissionInputSchema } from '@sfl/schemas';
import type { PermissionInput } from '@sfl/schemas';

import { Can } from '../../shared/decorators/can.decorator';
import { ZodValidationPipe } from '../../shared/pipes/custom-pipe/zod-validation.pipe';
import { PermissionsService } from './permissions.service';

/** The page Roles and permissions (S8.28): the admin moves the threshold of an action. */
@ApiTags('permissions')
@Controller('permissions')
@Can('permissions.manage')
export class PermissionsController {
  constructor(private readonly permissions: PermissionsService) {}

  @Get()
  @Answers(['Permission'])
  list() {
    return this.permissions.list();
  }

  @Patch(':key')
  @ApiBody({ schema: openApiRef('PermissionInput') })
  @Answers('Permission')
  set(
    @Param('key') key: string,
    @Body(new ZodValidationPipe(permissionInputSchema))
    { min }: PermissionInput,
  ) {
    return this.permissions.set(key, min);
  }
}
