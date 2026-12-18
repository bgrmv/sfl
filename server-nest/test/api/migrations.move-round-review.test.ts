// The round review gets its own fields (S10.98): link → kornatovskyLink, the old texts → kornatovskyNote
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bearer, createPlayers, gameBody } from '../helpers/fixtures';
import { createTestApp, TestApp } from '../helpers/test-app';

interface Report {
  applied: boolean;
  games: number;
  gamesChanged: number;
  withLink: number;
  withText: number;
}

describe('API: POST /migrations/move-round-review', () => {
  let t: TestApp;

  const run = async (body?: Record<string, unknown>): Promise<Report> => {
    const res = await t
      .api()
      .post('/rest/migrations/move-round-review')
      .set('Authorization', bearer(t))
      .send(body ?? {});
    expect(res.status).toBe(201);
    return res.body.data as Report;
  };
  const game = (number: number) =>
    t.model('Game').collection.findOne<any>({ number });

  beforeAll(async () => {
    t = await createTestApp();
    const ids = (await createPlayers(t, 2)).map(p => p.id);
    const base = (number: number) => {
      const { kornatovskyLink, kornatovskyNote, description, ...rest } =
        gameBody(ids, { number }) as Record<string, unknown>;
      void kornatovskyLink;
      void kornatovskyNote;
      void description;
      return { ...rest, metadata: {} };
    };
    await t.model('Game').collection.insertMany([
      {
        ...base(1),
        link: ' https://sport.kornatovsky.lv/5-tur/ ',
        description: '4 января | Сезон 2024/25\n\nBMW — HONDA',
        notes: ['Wet pitch', ''],
      },
      { ...base(2), note: 'Old note', description: 'Old note', notes: [] },
      { ...base(3), link: '', description: '', notes: ['', ''] },
      {
        ...base(4),
        kornatovskyLink: 'https://sport.kornatovsky.lv/kept/',
        kornatovskyNote: 'Kept',
        description: 'A late winner',
      },
    ]);
  });

  afterAll(async () => {
    await t.close();
  });

  it('a dry run counts the games with the old fields and changes nothing', async () => {
    expect(await run()).toMatchObject({
      applied: false,
      games: 3,
      gamesChanged: 0,
    });
    expect((await game(1)).link).toBe(' https://sport.kornatovsky.lv/5-tur/ ');
  });

  it('apply moves the link and joins the texts without repeats, then drops the old fields', async () => {
    expect(await run({ apply: true })).toMatchObject({
      applied: true,
      games: 3,
      gamesChanged: 3,
      withLink: 1,
      withText: 2,
    });

    const first = await game(1);
    expect(first.kornatovskyLink).toBe('https://sport.kornatovsky.lv/5-tur/');
    expect(first.kornatovskyNote).toBe(
      '4 января | Сезон 2024/25\n\nBMW — HONDA\n\nWet pitch',
    );
    // The old description was the text of the site: it moves, the story starts empty
    expect(first.description).toBe('');
    for (const field of ['link', 'notes', 'note'])
      expect(first).not.toHaveProperty(field);

    expect((await game(2)).kornatovskyNote).toBe('Old note');
    expect(await game(3)).toMatchObject({
      kornatovskyLink: '',
      kornatovskyNote: '',
    });
    // A game saved by the new code keeps its review and its story
    expect(await game(4)).toMatchObject({
      kornatovskyLink: 'https://sport.kornatovsky.lv/kept/',
      kornatovskyNote: 'Kept',
      description: 'A late winner',
    });
  });

  it('is idempotent', async () => {
    expect(await run({ apply: true })).toMatchObject({
      games: 0,
      gamesChanged: 0,
    });
  });
});
