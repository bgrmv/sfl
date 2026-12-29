import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { runProgram } from './run-program';

/** `mongodump` and `mongorestore` as child processes: one gzip archive of the database. */
@Injectable()
export class MongoDumper {
  constructor(private readonly config: ConfigService) {}

  async dump(file: string): Promise<void> {
    const url = this.config.getOrThrow<string>('DATABASE_URL');
    const db = this.config.getOrThrow<string>('DATABASE_DB');

    // Personal data: mongodump writes into the file it finds and keeps its mode
    await (await open(file, 'w', 0o600)).close();

    await withUrl(url, config =>
      runProgram(
        'mongodump',
        [
          `--config=${config}`,
          `--db=${db}`,
          `--archive=${file}`,
          '--gzip',
          '--quiet',
          // The memory of the container is shared with the site
          '--numParallelCollections=1',
        ],
        text => withoutSecrets(text, url),
      ),
    );
  }

  /** The archive into the database `to` of the check, never into the one it came from. */
  async restore(file: string, url: string, to: string): Promise<void> {
    const from = this.config.getOrThrow<string>('DATABASE_DB');
    await withUrl(url, config =>
      runProgram(
        'mongorestore',
        [
          `--config=${config}`,
          `--archive=${file}`,
          '--gzip',
          '--quiet',
          '--drop',
          `--nsInclude=${from}.*`,
          `--nsFrom=${from}.*`,
          `--nsTo=${to}.*`,
          '--stopOnError',
          '--numParallelCollections=1',
          '--numInsertionWorkersPerCollection=1',
        ],
        // A complaint may quote a document, and a document has names and emails
        text => withoutSecrets(text, url).replace(/\{.*\}/gs, '{…}'),
      ),
    );
  }
}

/** The URL has the password, and arguments are seen in the list of processes. */
async function withUrl(url: string, use: (config: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), 'sfl-dump-'));
  try {
    const config = join(dir, 'config.yaml');
    // A string of JSON is a string of YAML
    await writeFile(config, `uri: ${JSON.stringify(url)}\n`, { mode: 0o600 });
    await use(config);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The program may repeat the URL in its complaint. */
function withoutSecrets(text: string, url: string): string {
  const [, user, password] = /\/\/([^:@/]*)(?::([^@/]*))?@/.exec(url) ?? [];
  const secrets = [password, decoded(password), user, decoded(user)];
  return secrets.reduce<string>(
    (clean, secret) => (secret ? clean.replaceAll(secret, '***') : clean),
    text.replaceAll(url, '***'),
  );
}

function decoded(text?: string) {
  try {
    return text && decodeURIComponent(text);
  } catch {
    return text;
  }
}
