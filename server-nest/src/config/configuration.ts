import { Logger } from '@nestjs/common';
import { bool, cleanEnv, num, str } from 'envalid';
import {
  HS512_SECRET_LENGTH,
  MIN_SECRET_LENGTH,
} from '../entities/auth/auth.constants';
import { assertLocalDatabase } from '../shared/utils/local-database';

export default () => {
  const env = cleanEnv(process.env, {
    STAGE: str(),

    DATABASE_URL: str(),
    DATABASE_DB: str(),

    PORT: num({ default: 3001 }), // Server PORT
    CLIENT_HOSTNAME: str(),
    CLIENT_PORT: num(),

    // Where the uploaded photos are kept (S10.19); a volume in production
    MEDIA_DIR: str({ default: './_media' }),

    // The most the photos may take on the disk, which other projects use too (S15.12)
    MEDIA_LIMIT_GB: num({ default: 15 }),

    // The disk the site may count on, when it is less than the real one (S9.3): in WSL the
    // real one is a virtual disk of 1 TB. 0: the real disk
    SERVER_DISK_GB: num({ default: 0 }),

    // How often the load of the server is written down (S9.3), in minutes; 0: never
    SERVER_SAMPLE_MIN: num({ default: 1 }),

    // Dumps of the database by schedule (S6.10): at the start and then every few days
    BACKUP_ENABLED: bool({ default: false }),
    BACKUP_DIR: str({ default: '../_backups/auto' }),
    BACKUP_EVERY_DAYS: num({ default: 7 }),
    BACKUP_KEEP: num({ default: 8 }),
    // No dump at the start when the last one is younger: a row of restarts would push
    // the old dumps out. 0: a dump at every start
    BACKUP_START_GAP_HOURS: num({ default: 24 }),

    // Alerts of the server to the owner (S13.18): the disk and the dumps; empty: no alerts
    TELEGRAM_BOT_TOKEN: str({ default: '' }),
    TELEGRAM_CHAT_ID: str({ default: '' }),

    // Comments of visitors: a few per address in a window (S10.22)
    COMMENT_LIMIT: num({ default: 3 }),
    COMMENT_WINDOW_SEC: num({ default: 300 }),

    ACCESS_TOKEN_SECRET: str(),
    REFRESH_TOKEN_SECRET: str(),

    // Sign-in with Google (S8.13, ADR 0021); empty: the routes answer 503
    GOOGLE_CLIENT_ID: str({ default: '' }),
    GOOGLE_CLIENT_SECRET: str({ default: '' }),
    GOOGLE_REDIRECT_URI: str({ default: '' }),
    // Open registration (S8.20, ADR 0027): an unknown Google account may create a USER
    REGISTRATION_OPEN: bool({ default: false }),

    // Rate limits (S8.11). Sign-in is strict, the rest of the API is soft.
    SIGN_IN_LIMIT: num({ default: 5 }), // starts of a sign-in per window, per IP
    SIGN_IN_WINDOW_SEC: num({ default: 60 }),
    API_LIMIT: num({ default: 300 }), // requests per window, per IP
    API_WINDOW_SEC: num({ default: 60 }),
    // The routes that send the statistics of every player (S13.8): per window, per IP and route
    STATS_LIMIT: num({ default: 60 }),
    STATS_WINDOW_SEC: num({ default: 60 }),
  });

  // setInterval overflows past 24.8 days and fires without a pause
  if (!(env.BACKUP_EVERY_DAYS > 0 && env.BACKUP_EVERY_DAYS <= 24)) {
    throw new Error('BACKUP_EVERY_DAYS must be more than 0 and at most 24');
  }
  if (!Number.isInteger(env.BACKUP_KEEP) || env.BACKUP_KEEP < 1) {
    throw new Error('BACKUP_KEEP must be a whole number, at least 1');
  }

  // A dev or test run never gets a remote (production) database
  assertLocalDatabase(env.DATABASE_URL, process.env.NODE_ENV);

  // A weak or shared secret makes tokens forgeable, so the app does not start (S8.12)
  const { ACCESS_TOKEN_SECRET: access, REFRESH_TOKEN_SECRET: refresh } = env;
  if (access.length < MIN_SECRET_LENGTH || refresh.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be at least ${MIN_SECRET_LENGTH} characters`,
    );
  }
  if (access === refresh) {
    throw new Error(
      'ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET must be different',
    );
  }
  for (const name of ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'] as const) {
    if (env[name].length < HS512_SECRET_LENGTH) {
      new Logger('Configuration').warn(
        `${name} is shorter than ${HS512_SECRET_LENGTH} characters: change it (S13.3)`,
      );
    }
  }

  return { ...env };
};
