import { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

import { pages } from './entities/previews/pages.middleware';
import { PreviewsService } from './entities/previews/previews.service';
import { buildOpenApiDocument } from './openapi';

/**
 * What every instance of the app needs, for `main.ts` and for the API tests,
 * so that they cannot drift apart: prefix, cookies, security headers.
 * Swagger is development only: in production the API does not describe itself.
 */
export function configureApp(
  app: INestApplication,
  { production }: { production: boolean },
): void {
  app.setGlobalPrefix('rest');

  // HSTS and CSP are set by the reverse proxy: deploy/caddy/sfl.caddy (S13.4); CORP stays open for the client
  app.use(
    helmet({
      contentSecurityPolicy: false,
      strictTransportSecurity: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());
  // Before the static files, which would give every page the same head (S10.78)
  app.use(pages(app.get(PreviewsService, { strict: false })));

  if (!production) {
    SwaggerModule.setup('rest', app, buildOpenApiDocument(app));
  }
}
