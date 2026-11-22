/** Hosts the dev seed is allowed to wipe: the local machine and the dev-container database. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'mongodb']);

export const SEED_DATABASE = 'sfl';

export interface SeedTarget {
  url?: string;
  dbName?: string;
  stage?: string;
  nodeEnv?: string;
}

/** Hostnames of a MongoDB URL, also a multi-host one (`mongodb://a:1,b:2/?x=y`). */
function hostsOf(url: string): string[] {
  const rest = url.replace(/^mongodb:\/\//, '').replace(/^[^@/]*@/, '');
  return rest
    .split(/[/?]/)[0]
    .split(',')
    .map(host => host.replace(/:\d+$/, '').toLowerCase());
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
  const hosts = hostsOf(url);
  if (!hosts.length || hosts.some(host => !LOCAL_HOSTS.has(host))) {
    throw new Error(
      `seed:dev runs only on a local MongoDB (${[...LOCAL_HOSTS].join(', ')})`,
    );
  }
  if (dbName !== SEED_DATABASE) {
    throw new Error(`seed:dev runs only on the database "${SEED_DATABASE}"`);
  }
}
