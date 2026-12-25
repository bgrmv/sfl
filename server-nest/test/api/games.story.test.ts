// The story of a game (S10.39): plain text up to 5000 characters, public with the game.
import { STORY_MAX } from '@sfl/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  bearer,
  createPlayers,
  gameBody,
  lockGame,
  postGame,
} from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

describe('API: the story of a game', () => {
  let t: TestApp;
  let ids: [string, string];
  let counter = 0;

  beforeAll(async () => {
    t = await createTestApp();
    const players = await createPlayers(t, 2);
    ids = [players[0].id, players[1].id];
  });
  afterAll(() => t.close());

  const admin = () => ({ Authorization: bearer(t) });
  const post = (overrides: Record<string, unknown>) =>
    t
      .api()
      .post('/rest/games')
      .set(admin())
      .send(
        gameBody(ids, { number: ++counter, status: 'draft', ...overrides }),
      );

  it('takes 5000 characters and refuses one more, on creation and on a change', async () => {
    const full = await post({ description: 'x'.repeat(STORY_MAX) });
    expect(full.status, JSON.stringify(full.body)).toBe(201);
    expect(full.body.data.description).toHaveLength(5000);

    const over = 'x'.repeat(STORY_MAX + 1);
    const refused = await post({ description: over });
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('description');

    const { id } = full.body.data;
    await lockGame(t, id);
    const patched = await t
      .api()
      .patch(`/rest/games/${id}`)
      .set(admin())
      .send({ description: over });
    expect(patched.status).toBe(400);
    expect(JSON.stringify(patched.body)).toContain('description');
  });

  it('is public only with the game, as it was typed; the note of the staff stays apart', async () => {
    const text = 'Rain.\n\n<b>A late</b> winner https://example.com';
    const draft = await post({ description: text, staffNote: 'Ask Nik' });
    expect(draft.status, JSON.stringify(draft.body)).toBe(201);
    const hidden = await t.api().get(`/rest/games/${draft.body.data.id}`);
    expect(JSON.stringify(hidden.body)).not.toContain('A late');

    const open = await postGame(
      t,
      gameBody(ids, {
        number: ++counter,
        status: 'published',
        description: text,
        staffNote: 'Ask Nik',
      }),
    );
    expect(open.status, JSON.stringify(open.body)).toBe(201);
    const guest = await t.api().get(`/rest/games/${open.body.data.id}`);
    expect(guest.status).toBe(200);
    expect(guest.body.data.description).toBe(text);
    expect(JSON.stringify(guest.body)).not.toContain('Ask Nik');
  });
});
