import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { from, Observable, switchMap } from 'rxjs';

import { BackupsService, DumpRunningError } from './backups.service';

/** A migration with `apply: true` starts with a dump, and does not start without one (S6.12). */
@Injectable()
export class BeforeMigrationInterceptor implements NestInterceptor {
  constructor(private readonly backups: BackupsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { body } = context.switchToHttp().getRequest<Request>();
    // Before the validation: an invalid body with `apply` costs one dump and is refused after
    if (body?.apply !== true || !this.backups.enabled) return next.handle();
    return from(this.dump()).pipe(switchMap(() => next.handle()));
  }

  private async dump() {
    const dump = await this.backups.create('premigration').catch(error => {
      if (error instanceof DumpRunningError) {
        throw new ConflictException(
          'A dump is running: the migration is not started, try again when it ends',
        );
      }
      throw error;
    });
    if (!dump.verified) {
      throw new ServiceUnavailableException(
        `The migration is not started: the dump before it failed (${dump.error})`,
      );
    }
  }
}
