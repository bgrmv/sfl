import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'node:child_process';
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A dump that hangs would block every next one. */
const TIMEOUT = 30 * 60_000;
/** The reason of a failure is in the last lines. */
const STDERR_TAIL = 2_000;

/** `mongodump` as a child process: one gzip archive of the database of the app. */
@Injectable()
export class MongoDumper {
  constructor(private readonly config: ConfigService) {}

  async dump(file: string): Promise<void> {
    const url = this.config.getOrThrow<string>('DATABASE_URL');
    const db = this.config.getOrThrow<string>('DATABASE_DB');

    // Personal data: mongodump writes into the file it finds and keeps its mode
    await (await open(file, 'w', 0o600)).close();

    // The URL has the password, and arguments are seen in the list of processes
    const dir = await mkdtemp(join(tmpdir(), 'sfl-dump-'));
    try {
      const config = join(dir, 'config.yaml');
      // A string of JSON is a string of YAML
      await writeFile(config, `uri: ${JSON.stringify(url)}\n`, { mode: 0o600 });
      await run(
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
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

function run(args: string[], clean: (text: string) => string): Promise<void> {
  return new Promise((done, reject) => {
    const child = spawn('mongodump', args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: TIMEOUT,
      // Not the secrets of the app
      env: { PATH: process.env.PATH, GOMEMLIMIT: '96MiB' },
    });
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL);
    });
    child.on('error', (error: NodeJS.ErrnoException) =>
      reject(
        error.code === 'ENOENT'
          ? new Error('mongodump is not installed')
          : error,
      ),
    );
    child.on('close', (code, signal) => {
      if (code === 0) return done();
      const end = signal ? `stopped by ${signal}` : `exited with code ${code}`;
      reject(new Error(`mongodump ${end}: ${clean(stderr).trim()}`));
    });
  });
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
