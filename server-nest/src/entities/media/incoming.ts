import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MulterModuleOptions } from '@nestjs/platform-express';
import type { Request } from 'express';
import { unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { finalize, type Observable } from 'rxjs';

export type IncomingFiles = Partial<
  Record<'file' | 'cover' | 'motion', Express.Multer.File[]>
>;

/** Beside the album, on the same disk: a received video is moved, not copied. */
export const incomingDir = (mediaDir: string) => join(mediaDir, 'incoming');

/** A video goes straight to the disk; the name the browser sends is not used. */
export const incomingFiles = (config: ConfigService): MulterModuleOptions => ({
  dest: incomingDir(resolve(config.getOrThrow<string>('MEDIA_DIR'))),
});

/**
 * Erases the received files when the request is over, however it ended: also when the fields beside
 * them are wrong and the handler never ran. Stands before the interceptor that receives them.
 */
@Injectable()
export class EraseIncoming implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    return next.handle().pipe(
      finalize(() => {
        const files = Object.values((req.files ?? {}) as IncomingFiles).flat();
        for (const file of files) {
          // The video of a good request is in the album already
          void unlink(file.path).catch(() => undefined);
        }
      }),
    );
  }
}
