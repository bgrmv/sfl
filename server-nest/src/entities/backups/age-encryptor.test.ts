import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';

import { AgeEncryptor } from './age-encryptor';

describe('age (S6.12)', () => {
  const path = process.env.PATH;
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sfl-age-'));
    await mkdir(join(dir, 'bin'));
    // A stand-in for the program: what matters is how it is called
    await writeFile(
      join(dir, 'bin', 'age'),
      `#!/bin/sh\necho "$@" > ${dir}/args\necho secret > "$4"\n`,
    );
    await chmod(join(dir, 'bin', 'age'), 0o755);
    process.env.PATH = `${join(dir, 'bin')}:${path}`;
  });
  afterEach(async () => {
    process.env.PATH = path;
    await rm(dir, { recursive: true, force: true });
  });

  it('encrypts to the public key, the file readable by its owner only', async () => {
    const out = join(dir, 'out.age');
    await new AgeEncryptor(
      new ConfigService({ BACKUP_AGE_RECIPIENT: 'age1key' }),
    ).encrypt(join(dir, 'plain'), out);

    expect(await readFile(join(dir, 'args'), 'utf8')).toBe(
      `--recipient age1key --output ${out} ${join(dir, 'plain')}\n`,
    );
    expect((await stat(out)).mode & 0o777).toBe(0o600);
  });
});
