import { Types } from 'mongoose';
import type { TestApp } from './test-app';

/** A game deleted before S10.156: the API has no way to make one any more. */
export const markDeleted = (t: TestApp, id: string) =>
  t.model('Game').collection.updateOne(
    { _id: new Types.ObjectId(id) },
    {
      $set: {
        deletedAt: new Date(),
        status: 'draft',
        confirmations: [],
        lock: null,
      },
    },
  );
