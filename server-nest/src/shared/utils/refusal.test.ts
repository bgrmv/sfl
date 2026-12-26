// A visitor reads the errors in their own language (S10.206): a text without a key would come
// to them in English. The files a guest or a USER reaches keep only the listed English texts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The file and its texts that only the staff, or a developer who calls the API, can meet. */
const VISITOR_FILES: Record<string, string[]> = {
  'entities/auth/auth.service.ts': ['No administrator to sign in as'],
  'entities/auth/invitations.service.ts': [],
  'entities/auth/registration.service.ts': ['The role USER is not found'],
  'entities/avatars/avatars.service.ts': [],
  'entities/comments/comments.service.ts': [
    'Another person approves your comment',
  ],
  'entities/games/games-calendar.service.ts': [],
  'entities/notifications/notifications.service.ts': [
    'before is the `next` of a portion',
  ],
  'entities/users/me.controller.ts': [],
  'entities/users/player-claims.service.ts': [
    'You cannot approve your own claim',
    'The person is already linked to a player',
  ],
  'shared/images/images.service.ts': [],
  'shared/pipes/object-id.pipe.ts': [],
  'shared/utils/season-param.ts': [],
};

describe('the errors of a visitor have a key', () => {
  it.each(Object.entries(VISITOR_FILES))('%s', (file, staffOnly) => {
    const source = readFileSync(join(__dirname, '../..', file), 'utf8');
    const texts = [
      ...source.matchAll(/new \w+Exception\(\s*(?:'([^']+)'|`(.+?)`,?\s*\))/g),
    ].map(([, plain, template]) => plain ?? template);
    expect(texts).toEqual(staffOnly);
  });
});
