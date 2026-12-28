import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, createConnection } from 'mongoose';

import { MongoDumper } from './mongo-dumper';
import type { Counts } from './rules';

/** Never the name of a database of the app: the check drops it. */
const CHECK_DB = 'sfl_restore_check';

type Db = NonNullable<Connection['db']>;

async function countsOf(db: Db): Promise<Counts> {
  const collections = await db
    .listCollections({ type: 'collection' }, { nameOnly: true })
    .toArray();
  const counts: Counts = {};
  for (const { name } of collections) {
    if (name.startsWith('system.')) continue;
    counts[name] = await db.collection(name).countDocuments();
  }
  return counts;
}

/** Restores a dump into a MongoDB of its own and counts the documents there and here. */
@Injectable()
export class RestoreCheck {
  constructor(
    private readonly config: ConfigService,
    private readonly dumper: MongoDumper,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /** Documents of the database of the app now. */
  count(): Promise<Counts> {
    return countsOf(this.connection.db!);
  }

  async restore(file: string): Promise<Counts> {
    const url = this.config.getOrThrow<string>('BACKUP_VERIFY_URL');
    if (!url) throw new Error('BACKUP_VERIFY_URL is not set');
    const check = await createConnection(url, {
      dbName: CHECK_DB,
      serverSelectionTimeoutMS: 10_000,
    }).asPromise();
    try {
      await check.db!.dropDatabase();
      await this.dumper.restore(file, url, CHECK_DB);
      return await countsOf(check.db!);
    } finally {
      await check.db!.dropDatabase().catch(() => undefined);
      await check.close();
    }
  }
}
