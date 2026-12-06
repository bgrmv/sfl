/** Hosts of a developer machine: the local machine and the database of the dev-container. */
export const LOCAL_HOSTS: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
  'mongodb',
]);

/** Hostnames of a MongoDB URL, also a multi-host one (`mongodb://a:1,b:2/?x=y`). */
export function mongoHosts(url: string): string[] {
  const rest = url.replace(/^mongodb:\/\//, '').replace(/^[^@/]*@/, '');
  return rest
    .split(/[/?]/)[0]
    .split(',')
    .map(host => host.replace(/:\d+$/, '').toLowerCase());
}

/** True only for `mongodb://` (no `mongodb+srv`) with every host local. */
export function isLocalMongoUrl(url: string): boolean {
  if (!url.startsWith('mongodb://')) return false;
  const hosts = mongoHosts(url);
  return hosts.length > 0 && hosts.every(host => LOCAL_HOSTS.has(host));
}

/**
 * Outside production the app never connects to a remote database: a dev server
 * with a production connection string could write into the production data
 * (ADR 0023). Never prints the URL, it may hold a password.
 */
export function assertLocalDatabase(
  url: string,
  nodeEnv: string | undefined,
): void {
  if (nodeEnv === 'production' || isLocalMongoUrl(url)) return;
  throw new Error(
    `Outside production DATABASE_URL must be a local mongodb:// URL (${[...LOCAL_HOSTS].join(', ')}), not Atlas or a remote host`,
  );
}
