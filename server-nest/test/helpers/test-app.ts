import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Connection, Model } from 'mongoose';
import request from 'supertest';
import { inject } from 'vitest';

import { configureApp } from '../../src/app.setup';
import { AuthService } from '../../src/entities/auth/auth.service';

// The Google addresses of the test accounts: there are no passwords (S8.19)
export const ADMIN_EMAIL = 'admin@sfl.test';
export const MODERATOR_EMAIL = 'moderator@sfl.test';
export const EDITOR_EMAIL = 'editor@sfl.test';
export const USER_EMAIL = 'user@sfl.test';
export const TEST_ACCESS_SECRET =
  'test-access-secret-as-long-as-the-hash-of-hs512-at-least-64-characters';
export const TEST_REFRESH_SECRET =
  'test-refresh-secret-as-long-as-the-hash-of-hs512-at-least-64-characters';

/**
 * A database of its own in the MongoDB of the run (test/helpers/mongo.global.ts):
 * the workers share the server, never a database.
 */
let databases = 0;
export const ownDatabase = (prefix = 'sfl-test') =>
  `${prefix}-${process.pid}-${++databases}`;

export interface TestApp {
  app: INestApplication;
  /** Access token of the ADMIN, from a real session (as after Google). */
  token: string;
  /** Access token of a MODERATOR: confirms games, changes nothing else. */
  moderatorToken: string;
  /** Access token of an EDITOR: enters the data of the league (ADR 0030). */
  editorToken: string;
  /** Access token of a plain USER (no admin rights). */
  userToken: string;
  /** Raw Mongoose models, to seed and inspect the database directly. */
  model: <T = any>(name: string) => Model<T>;
  api: () => ReturnType<typeof request>;
  /**
   * A new session of the user with this email, as the Google callback opens it:
   * the access token, the refresh token and the cookie that carries it.
   */
  signIn: (email: string) => Promise<{
    accessToken: string;
    refreshToken: string;
    cookie: string;
  }>;
  /**
   * A new access token of the same person: a change of the account (a role, a
   * block, a detached Google account) voids the one the test held (S13.2).
   */
  renew: (accessToken: string) => Promise<string>;
  close: () => Promise<void>;
}

/**
 * The real AppModule on an in-memory MongoDB: nothing external is needed.
 * Shares `configureApp` with main.ts but skips HTTPS, Swagger and CORS.
 */
export async function createTestApp(
  env: Record<string, string> = {},
): Promise<TestApp> {
  // Photos of a test never land in the folder of the dev server
  const mediaDir = await mkdtemp(join(tmpdir(), 'sfl-media-'));
  const backupDir = await mkdtemp(join(tmpdir(), 'sfl-dumps-'));
  Object.assign(process.env, {
    MEDIA_DIR: mediaDir,
    BACKUP_DIR: backupDir,
    BACKUP_VERIFY_URL: '',
    STAGE: 'test',
    DATABASE_URL: inject('mongoUri'),
    DATABASE_DB: ownDatabase(),
    PORT: '0',
    CLIENT_HOSTNAME: 'http://localhost',
    CLIENT_PORT: '4200',
    PUBLIC_URL: '',
    ACCESS_TOKEN_SECRET: TEST_ACCESS_SECRET,
    REFRESH_TOKEN_SECRET: TEST_REFRESH_SECRET,
    // The limits stay out of the way of the tests; a test of the limit lowers them
    SIGN_IN_LIMIT: '1000',
    API_LIMIT: '100000',
    STATS_LIMIT: '100000',
    COMMENT_LIMIT: '100000',
    // No timer: a test of the load writes the samples itself (S9.3)
    SERVER_SAMPLE_MIN: '0',
    SERVER_DISK_GB: '0',
    BACKUP_ENABLED: 'false',
    // No test writes to a real chat (S13.18)
    TELEGRAM_BOT_TOKEN: '',
    TELEGRAM_CHAT_ID: '',
    // Off as in prod; a test of registration turns it on (S8.20)
    REGISTRATION_OPEN: 'false',
    ...env,
  });

  // Config is read from process.env at import time of the module graph
  const { AppModule } = await import('../../src/app.module');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.useLogger(false);
  configureApp(app, { production: true }); // no Swagger: faster, and what runs in prod
  await app.init();
  // Mongoose builds the indexes in the background: a test of a unique one must not outrun it
  const { models } = app.get<Connection>(getConnectionToken());
  await Promise.all(Object.values(models).map(model => model.init()));

  const model = <T = any>(name: string) =>
    app.get<Model<T>>(getModelToken(name), { strict: false });

  // An admin, a moderator and a plain user with real sessions
  // The development admin seeder may have created ADMIN already: upsert
  const roles = [];
  for (const name of ['ADMIN', 'USER', 'MODERATOR', 'EDITOR']) {
    roles.push(
      await model('Role').findOneAndUpdate(
        { name },
        { name },
        { upsert: true, returnDocument: 'after' },
      ),
    );
  }
  await model('User').create([
    {
      email: ADMIN_EMAIL,
      name: 'Admin',
      roles: [roles[0]._id],
    },
    {
      email: USER_EMAIL,
      name: 'User',
      roles: [roles[1]._id],
    },
    {
      email: MODERATOR_EMAIL,
      name: 'Moderator',
      roles: [roles[2]._id],
    },
    {
      email: EDITOR_EMAIL,
      name: 'Editor',
      roles: [roles[3]._id],
    },
  ]);

  const auth = app.get(AuthService);
  const signIn = async (email: string) => {
    const user = await model('User').findOne({ email }).lean().exec();
    if (!user) throw new Error(`No test user ${email}`);
    const tokens = await auth.startSession(String(user._id));
    return { ...tokens, cookie: `refreshToken=${tokens.refreshToken}` };
  };

  return {
    app,
    token: (await signIn(ADMIN_EMAIL)).accessToken,
    moderatorToken: (await signIn(MODERATOR_EMAIL)).accessToken,
    editorToken: (await signIn(EDITOR_EMAIL)).accessToken,
    userToken: (await signIn(USER_EMAIL)).accessToken,
    model,
    api: () => request(app.getHttpServer()),
    signIn,
    renew: async accessToken => {
      const { _id } = app
        .get(JwtService, { strict: false })
        .decode(accessToken);
      return (await auth.startSession(_id)).accessToken;
    },
    close: async () => {
      // The server lives on for the other files: its memory goes back now
      await app.get<Connection>(getConnectionToken()).dropDatabase();
      await app.close();
      await rm(mediaDir, { recursive: true, force: true });
      await rm(backupDir, { recursive: true, force: true });
    },
  };
}
