// One in-memory MongoDB for the whole run (S2.9): every test app gets its own database
// in it. A mongod per file cost a start each and raced the other workers for a port.
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

export default async function setup(project: TestProject) {
  // A one-node replica set, as in dev and prod (ADR 0014): transactions need it.
  // A small cache: the default one is half of the memory of the machine
  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ args: ['--wiredTigerCacheSizeGB', '0.5'] }],
  });
  project.provide('mongoUri', mongo.getUri());

  return async () => {
    await mongo.stop();
  };
}
