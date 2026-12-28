import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { open } from 'node:fs/promises';

import { runProgram } from './run-program';

/**
 * `age` with the public key of the owner: the server cannot open what it has written, and a
 * stolen sign-in of an admin downloads a file that is of no use.
 */
@Injectable()
export class AgeEncryptor {
  constructor(private readonly config: ConfigService) {}

  async encrypt(plain: string, file: string): Promise<void> {
    await (await open(file, 'w', 0o600)).close();
    await runProgram('age', [
      '--recipient',
      this.config.getOrThrow<string>('BACKUP_AGE_RECIPIENT'),
      '--output',
      file,
      plain,
    ]);
  }
}
