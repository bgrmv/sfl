import { openApiRef } from '@sfl/schemas';
import { Answers } from 'src/shared/decorators/answers.decorator';
import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  UsePipes,
} from '@nestjs/common';
import { ApiBody, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Can } from '../../shared/decorators/can.decorator';

import { Public } from 'src/shared/decorators/public.decorator';
import { ZodValidationPipe } from 'src/shared/pipes/custom-pipe/zod-validation.pipe';
import { TeamSaveDTO } from './team.dto';
import { ITeam } from './team.schema';
import { TeamsService } from './teams.service';

@ApiTags('teams')
@Controller('teams')
export class TeamsController {
  constructor(private teamsService: TeamsService) {}

  @Public()
  @Get()
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Get all teams records',
  })
  @Answers(['Team'])
  async find() {
    return await this.teamsService.find();
  }

  @Can('teams.edit')
  @Post()
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'The record has been successfully created.',
  })
  @UsePipes(new ZodValidationPipe(TeamSaveDTO))
  @ApiBody({ schema: openApiRef('TeamInput') })
  @Answers('Team')
  async save(@Body() team: ITeam) {
    return await this.teamsService.save(team);
  }
}
