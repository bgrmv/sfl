import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Req,
} from '@nestjs/common';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import {
  featureAudienceInputSchema,
  featureFlagSchema,
  openApiRef,
} from '@sfl/schemas';
import type { FeatureAudienceInput } from '@sfl/schemas';
import type { Request } from 'express';

import { Answers } from '../../shared/decorators/answers.decorator';
import { Can } from '../../shared/decorators/can.decorator';
import { Public } from '../../shared/decorators/public.decorator';
import { ZodValidationPipe } from '../../shared/pipes/custom-pipe/zod-validation.pipe';
import { FeaturesService } from './features.service';

/**
 * Feature flags by role (S8.29). A flag shows a feature and gives no right to
 * it: every route keeps its own `@Can`.
 */
@ApiTags('features')
@Controller('features')
export class FeaturesController {
  constructor(private readonly features: FeaturesService) {}

  /** For the person who asks, a guest too; the audiences themselves are not told. */
  @Get()
  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Answers('Features')
  mine(@Req() req: Request & { user?: { roles?: string[] } }) {
    return this.features.seenBy(req.user?.roles ?? []);
  }

  @Get('audiences')
  @Can('permissions.manage')
  @Answers(['FeatureAudience'])
  list() {
    return this.features.list();
  }

  @Patch(':key')
  @Can('permissions.manage')
  @ApiBody({ schema: openApiRef('FeatureAudienceInput') })
  @Answers('FeatureAudience')
  set(
    @Param('key', new ZodValidationPipe(featureFlagSchema)) key: string,
    @Body(new ZodValidationPipe(featureAudienceInputSchema))
    { audience }: FeatureAudienceInput,
  ) {
    return this.features.set(key, audience);
  }
}
