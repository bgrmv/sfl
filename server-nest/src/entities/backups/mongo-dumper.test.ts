import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';

import { MongoDumper } from './mongo-dumper';

const URL = 'mongodb://league:p%40ss-word@localhost:27017/?replicaSet=rs0';

describe('mongodump (S6.10)', () => {
  const path = process.env.PATH;
  let dir: string;
  let bin: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-dumper-'));
    bin = join(dir, 'bin');
    await mkdir(bin);
  });
  afterEach(async () => {
    process.env.PATH = path;
    delete process.env.ACCESS_TOKEN_SECRET;
    await rm(dir, { recursive: true, force: true });
  });

  /** A stand-in for the program: what matters is how it is called. */
  const program = async (script: string) => {
    await writeFile(join(bin, 'mongodump'), `#!/bin/sh\n${script}\n`);
    await chmod(join(bin, 'mongodump'), 0o755);
    process.env.PATH = `${bin}:${path}`;
  };
  const dumper = () =>
    new MongoDumper(
      new ConfigService({ DATABASE_URL: URL, DATABASE_DB: 'sfl' }),
    );

  it('writes the archive, readable by its owner only', async () => {
    await program(
      'for a; do case "$a" in --archive=*) echo data > "${a#--archive=}";; esac; done',
    );
    const file = join(dir, 'out.gz');
    await dumper().dump(file);
    expect(await readFile(file, 'utf8')).toBe('data\n');
    expect((await stat(file)).mode & 0o777).toBe(0o600);
  });

  it('keeps the address of the database out of the arguments and the environment', async () => {
    process.env.ACCESS_TOKEN_SECRET = 'a-secret-of-the-app';
    await program(
      `echo "$@" > ${dir}/args; env > ${dir}/env; for a; do case "$a" in --config=*) cp "\${a#--config=}" ${dir}/config; echo "\${a#--config=}" > ${dir}/where;; esac; done`,
    );
    await dumper().dump(join(dir, 'out.gz'));

    const args = await readFile(join(dir, 'args'), 'utf8');
    expect(args).toContain('--db=sfl');
    expect(args).toContain('--gzip');
    expect(args).not.toContain('mongodb://');
    const env = await readFile(join(dir, 'env'), 'utf8');
    expect(env).not.toContain('a-secret-of-the-app');
    expect(env).not.toContain('p%40ss-word');
    expect(await readFile(join(dir, 'config'), 'utf8')).toContain(URL);
    // The file with the password lives only as long as the program
    const where = (await readFile(join(dir, 'where'), 'utf8')).trim();
    await expect(stat(where)).rejects.toThrow('ENOENT');
  });

  it('tells why it failed, without the address and the password', async () => {
    await program(
      `echo "Failed: cannot connect to ${URL} with p@ss-word" >&2; exit 1`,
    );
    const error = await dumper()
      .dump(join(dir, 'out.gz'))
      .catch(e => e);
    expect(error.message).toContain('code 1');
    expect(error.message).toContain('cannot connect');
    expect(error.message).not.toContain('ss-word');
    expect(error.message).not.toContain('league');
  });

  it('says that the program is not installed', async () => {
    process.env.PATH = join(dir, 'empty');
    await expect(dumper().dump(join(dir, 'out.gz'))).rejects.toThrow(
      /mongodump is not installed/,
    );
    expect(await readdir(dir)).toContain('bin');
  });
});
