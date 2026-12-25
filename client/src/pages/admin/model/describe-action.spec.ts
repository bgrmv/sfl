import { describe, expect, it } from 'vitest';
import { describeAction } from './describe-action';

describe('describeAction', () => {
  it.each([
    ['POST', '/rest/games', 'created a game'],
    ['PATCH', '/rest/games/:id', 'changed a game'],
    ['PUT', '/rest/games/:id', 'changed a game'],
    ['DELETE', '/rest/games/:id', 'deleted a game'],
    ['POST', '/rest/media', 'created a photo'],
    ['PATCH', '/rest/comments/:id', 'moderated a comment'],
    ['DELETE', '/rest/comments/:id', 'deleted a comment'],
    ['POST', '/rest/players/:id/anonymize', 'anonymized a player'],
    ['POST', '/rest/players/recalculations/full', 'recalculated statistics'],
    ['DELETE', '/rest/users/:id/google', 'reset a Google account'],
    ['POST', '/rest/users/:id/block', 'blocked a user'],
    ['POST', '/rest/seasons/:season/closing', 'closed a season'],
    [
      'POST',
      '/rest/seasons/:season/closing/reopen',
      'opened a closed season again',
    ],
    [
      'PUT',
      '/rest/seasons/:season/closing/tasks/:key/skip',
      'did a task of the closing of a season',
    ],
    ['POST', '/rest/users/:id/unblock', 'unblocked a user'],
    ['PUT', '/rest/users/:id/state', 'changed the state of a user'],
    ['DELETE', '/rest/players/:id', 'archived a player'],
    ['DELETE', '/rest/players/:id/photo', 'deleted a player'],
  ])('%s %s is "%s"', (method, route, words) => {
    expect(describeAction(method, route)).toBe(words);
  });

  it('an unknown route stays as it is, so nothing is hidden', () => {
    expect(describeAction('POST', '/rest/unknown')).toBe('POST /rest/unknown');
  });
});
