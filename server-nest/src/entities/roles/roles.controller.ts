import { Answers } from 'src/shared/decorators/answers.decorator';
import { Body, Controller, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { roleInputSchema, type RoleInput } from './roles.dto';
import { Role } from './roles.schema';
import { RolesService } from './roles.service';
import { Can } from '../../shared/decorators/can.decorator';

@ApiTags('roles')
@Controller('roles')
export class RolesController {
  constructor(private rolesService: RolesService) {}

  @Can('roles.manage')
  @Post()
  @ApiBody({ type: Role })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Create a role',
  })
  @Answers({ $ref: getSchemaPath(Role) })
  async createRole(
    @Body(new ZodValidationPipe(roleInputSchema)) body: RoleInput,
  ) {
    return await this.rolesService.create(body);
  }
}
