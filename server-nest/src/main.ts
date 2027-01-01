import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import * as fs from 'fs';
import * as https from 'https';
import * as path from 'path';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

let httpsOptions;
if (process.env.NODE_ENV !== 'production') {
  // Load local SSL certificates for development
  const keyPath = path.resolve(__dirname, '../..', 'ssl', 'key.pem');
  const certPath = path.resolve(__dirname, '../..', 'ssl', 'cert.pem');
  httpsOptions = {
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
    passphrase: 'sfl.com',
  };
}

/**
 * How long a request may arrive: 250 MB of video take some 7 minutes at 5 Mbit/s, Node allows 5
 * (S15.20). A slow sender of headers is still cut after a minute (`headersTimeout`).
 */
const REQUEST_TIMEOUT = 30 * 60_000;

async function bootstrap() {
  const server = express();

  const app = await NestFactory.create(AppModule, new ExpressAdapter(server));
  const configService = app.get(ConfigService);

  const production = configService.getOrThrow('NODE_ENV') === 'production';

  // Behind the reverse proxy (one hop) the client IP comes from X-Forwarded-For;
  // the rate limit counts the real address (S8.11)
  if (production) {
    server.set('trust proxy', 1);
  }

  configureApp(app, { production });

  const [CLIENT_HOSTNAME, CLIENT_PORT] = [
    configService.getOrThrow('CLIENT_HOSTNAME'),
    configService.getOrThrow('CLIENT_PORT'),
  ];

  // Cors
  app.enableCors({
    origin: [CLIENT_HOSTNAME, `${CLIENT_HOSTNAME}:${CLIENT_PORT}`],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    preflightContinue: false,
    optionsSuccessStatus: 204,
    credentials: true,
  });

  // A deploy stops the container with SIGTERM: the requests in work get their answers,
  // then the app ends (S8.37). `useProcessExit`: as process 1 it cannot end itself by a signal
  if (production) {
    app.enableShutdownHooks(['SIGTERM'], { useProcessExit: true });
  }

  const PORT = configService.getOrThrow('PORT') || 3001;

  if (production) {
    app.getHttpServer().requestTimeout = REQUEST_TIMEOUT;
    app.listen(PORT, () => {
      new Logger('Bootstrap').log(`Server is running [http][${PORT}]`);
    });
  } else {
    await app.init();

    const secure = https.createServer(httpsOptions, server);
    secure.requestTimeout = REQUEST_TIMEOUT;
    secure.listen(PORT, () => {
      new Logger('Bootstrap').log(`Server is running [https][${PORT}]`);
    });
  }
}
bootstrap();
