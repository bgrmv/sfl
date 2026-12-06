import { isLocalMongoUrl, LOCAL_HOSTS } from '../shared/utils/local-database';

export const SEED_DATABASE = 'sfl';

export interface SeedTarget {
  url?: string;
  dbName?: string;
  stage?: string;
  nodeEnv?: string;
}

/**
 * The seed deletes data, so it only runs against the local database of the
 * dev-container. Throws with the reason otherwise; never prints the URL (it may
 * hold a password).
 */
export function assertDevDatabase({
  url,
  dbName,
  stage,
  nodeEnv,
}: SeedTarget): void {
  if (nodeEnv === 'production') {
    throw new Error('seed:dev refuses to run with NODE_ENV=production');
  }
  if (stage !== 'development') {
    throw new Error('seed:dev needs STAGE=development');
  }
  if (!url || !url.startsWith('mongodb://')) {
    throw new Error(
      'seed:dev needs DATABASE_URL as mongodb:// (no mongodb+srv, no Atlas)',
    );
  }
  if (!isLocalMongoUrl(url)) {
    throw new Error(
      `seed:dev runs only on a local MongoDB (${[...LOCAL_HOSTS].join(', ')})`,
    );
  }
  if (dbName !== SEED_DATABASE) {
    throw new Error(`seed:dev runs only on the database "${SEED_DATABASE}"`);
  }
}
