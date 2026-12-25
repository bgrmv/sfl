import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiProperty,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../shared/decorators/public.decorator';
import { HealthService } from './health.service';

class HealthDto {
  @ApiProperty({ example: 'ok', enum: ['ok'] })
  status: 'ok';
}

// Public for the outside monitoring: only "works" or "does not", no details (S9.2)
@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @ApiOkResponse({ type: HealthDto })
  @ApiServiceUnavailableResponse({
    description: 'The site cannot work now: the database does not answer',
  })
  @Get()
  async get(): Promise<HealthDto> {
    await this.healthService.check();
    return { status: 'ok' };
  }
}
