import {
  applyDecorators,
  Controller,
  Get,
  Param,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Public } from 'src/shared/decorators/public.decorator';
import { ObjectIdPipe } from 'src/shared/pipes/object-id.pipe';

import { PreviewsService } from './previews.service';

const Picture = (of: string) =>
  applyDecorators(
    Public(),
    ApiOkResponse({
      description: `The picture of a link in a messenger, 1200 × 630: ${of}`,
      content: {
        'image/png': { schema: { type: 'string', format: 'binary' } },
      },
    }),
  );

/** The pictures of the links (S10.78): only what a guest sees on the page itself. */
@ApiTags('previews')
@Controller('previews')
export class PreviewsController {
  constructor(private readonly previews: PreviewsService) {}

  @Picture('the league')
  @Get('default')
  league(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.send(this.previews.leaguePicture(), req, res);
  }

  @Picture('the score of a published game')
  @Get('games/:season/:number')
  async game(
    @Param('season') season: string,
    @Param('number') number: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(await this.previews.gamePicture(season, number), req, res);
  }

  @Picture('a player and the numbers of the career')
  @Get('players/:id')
  async player(
    @Param('id', ObjectIdPipe) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(await this.previews.playerPicture(id), req, res);
  }

  /** Not `@Header`: it would let a proxy keep a 404 too. */
  private async send(
    { etag, png }: ReturnType<PreviewsService['picture']>,
    req: Request,
    res: Response,
  ) {
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    if (req.fresh) {
      res.status(304);
      return null;
    }
    return new StreamableFile(await png(), { type: 'image/png' });
  }
}
