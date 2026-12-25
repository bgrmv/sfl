import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { finalize, Observable } from 'rxjs';
import { PublishedGamesCache } from '../statistics';

/** A migration may write games past GamesService, also when it fails half-way (S13.8). */
@Injectable()
export class ClearPublishedGamesInterceptor implements NestInterceptor {
  constructor(private readonly publishedGames: PublishedGamesCache) {}

  intercept(_: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(finalize(() => this.publishedGames.clear()));
  }
}
