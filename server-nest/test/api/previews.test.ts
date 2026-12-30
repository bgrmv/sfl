import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { PreviewsService } from '../../src/entities/previews/previews.service';
import { PublicLeague } from '../../src/entities/previews/public-league';
import {
  bearer,
  createPlayers,
  gameBody,
  postGame,
  stat,
  TEAM_RED,
  TEAM_WHITE,
} from '../helpers/fixtures';
import { createTestApp, type TestApp } from '../helpers/test-app';

// The head of every page is written by the server: a messenger runs no script (S10.78).

const SITE = 'https://sfl.test';
const SEASON = 2024;

const tag = (html: string, key: string) =>
  new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`).exec(
    html,
  )?.[1];
const title = (html: string) => /<title>(.*?)<\/title>/.exec(html)?.[1];
const canonical = (html: string) =>
  /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1];
const data = (html: string) =>
  [
    ...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),
  ].map(m => JSON.parse(m[1]));

describe(
  'previews of links and the head of a page',
  { timeout: 60_000 },
  () => {
    let t: TestApp;
    let dir: string;
    let ids: [string, string];
    let idle: string;
    let gameId: string;

    const get = (path: string) => t.api().get(path);
    /** The copy of the league in memory forgets at once. */
    const fresh = () => {
      (t.app.get(PublicLeague, { strict: false }) as any).kept = null;
    };
    const flag = (key: string, enabled: boolean) =>
      t
        .api()
        .patch(`/rest/features/${key}`)
        .set('Authorization', bearer(t))
        .send({ enabled })
        .expect(200);

    beforeAll(async () => {
      t = await createTestApp({ PUBLIC_URL: `${SITE}/` });
      dir = await mkdtemp(join(tmpdir(), 'sfl-page-'));
      const file = join(dir, 'index.html');
      await writeFile(
        file,
        '<!doctype html><html><head><title>SFL</title></head><body><sfl-root></sfl-root></body></html>',
      );
      t.app.get(PreviewsService, { strict: false }).indexFile = file;

      const [a, b, c] = await createPlayers(t, 3);
      ids = [a.id, b.id];
      idle = c.id;
      // The first one shows the surname, the second hides it
      const users = t.model('User');
      await users.updateOne(
        { nickname: a.nickname },
        { name: 'Ivan', surname: 'Bērziņš', surnameHidden: false },
      );
      await users.updateOne({ nickname: b.nickname }, { name: 'Pavel' });
      const game = await postGame(
        t,
        gameBody(ids, {
          season: SEASON,
          number: 3,
          statistics: [
            stat(ids[0], TEAM_WHITE.id, {
              isCaptain: true,
              isMVP: true,
              goalsByFoot: 2,
              position: 'GK',
            }),
            stat(ids[1], TEAM_RED.id, {
              isCaptain: true,
              goalsByFoot: 1,
              position: 'FWD',
            }),
          ],
        }),
      );
      gameId = game.body.data.id;
      await postGame(
        t,
        gameBody(ids, { season: SEASON, number: 4, status: 'draft' }),
      );
    });
    beforeEach(fresh);
    afterAll(async () => {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    });

    it('a game tells the teams, the score, the day and the MVP', async () => {
      const path = `/games/details/${SEASON}/3`;
      const res = await get(path).expect(200);
      expect(res.headers['content-type']).toMatch(/text\/html/);
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.text).toContain('<sfl-root>');
      expect(title(res.text)).toBe(
        'Team Ivan Bērziņš 2:1 Team Pavel S. · Game 3, S23/24 · SFL',
      );
      expect(tag(res.text, 'description')).toMatch(
        /^Saturday, \d+ December 2023\. MVP: Ivan Bērziņš\. /,
      );
      expect(canonical(res.text)).toBe(SITE + path);
      expect(tag(res.text, 'robots')).toMatch(/^index/);
      expect(tag(res.text, 'og:type')).toBe('article');
      expect(tag(res.text, 'og:image')).toMatch(
        new RegExp(`^${SITE}/rest/previews/games/${SEASON}/3\\?v=\\w+$`),
      );
      const [event, trail] = data(res.text);
      expect(event).toMatchObject({
        '@type': 'SportsEvent',
        startDate: '2023-12-16',
        eventStatus: 'https://schema.org/EventScheduled',
        // Google refuses a game without the place (S10.232)
        location: {
          '@type': 'Place',
          name: 'Dubulti',
          address: {
            '@type': 'PostalAddress',
            addressLocality: 'Jūrmala',
            addressCountry: 'Latvia',
          },
        },
        competitor: [{ name: 'Team Ivan Bērziņš' }, { name: 'Team Pavel S.' }],
        performer: [{ name: 'Team Ivan Bērziņš' }, { name: 'Team Pavel S.' }],
      });
      expect(
        trail.itemListElement.map((i: { item: string }) => i.item),
      ).toEqual([`${SITE}/`, `${SITE}/games`, SITE + path]);
    });

    it('a player tells the numbers of the career', async () => {
      const res = await get(`/players/${ids[0]}`).expect(200);
      expect(title(res.text)).toMatch(/^Ivan Bērziņš · No\. \d+.* · SFL$/);
      expect(tag(res.text, 'og:description')).toContain(
        '1 game, 2 goals, 0 assists, 1 MVP award',
      );
      expect(tag(res.text, 'og:type')).toBe('profile');
      expect(data(res.text)[0].mainEntity.name).toBe('Ivan Bērziņš');
    });

    it('a hidden surname is nowhere: pages, the sitemap', async () => {
      for (const path of [
        `/games/details/${SEASON}/3`,
        `/players/${ids[1]}`,
        `/compare?a=${ids[0]}&b=${ids[1]}`,
        '/sitemap.xml',
      ]) {
        const { text } = await get(path);
        expect(text, path).not.toContain('Secret');
      }
    });

    it('a draft answers as a game that never was', async () => {
      const [draft, none] = await Promise.all([
        get(`/games/details/${SEASON}/4`).expect(404),
        get(`/games/details/${SEASON}/40`).expect(404),
      ]);
      expect(draft.text).toBe(none.text);
      expect(tag(draft.text, 'robots')).toMatch(/^noindex/);
      // The site still opens: who may see the draft sees it
      expect(draft.text).toContain('<sfl-root>');
      await get(`/rest/previews/games/${SEASON}/4`).expect(404);
    });

    it('an unknown page, player or tag is a 404 with the page of the site', async () => {
      for (const path of [
        '/no-such-page',
        '/players/64b7f0f0f0f0f0f0f0f0ffff',
        '/players/not-an-id',
        `/games/details/${SEASON}/x`,
        '/tags/%E0%A4%A',
      ]) {
        const res = await get(path);
        expect(res.status, path).toBe(404);
        expect(res.text).toContain('<sfl-root>');
      }
    });

    it('home has one address, the old one leads to it (S10.232)', async () => {
      const { text } = await get('/').expect(200);
      expect(canonical(text)).toBe(`${SITE}/`);
      expect(title(text)).toBe('SFL · Amateur football league');
      expect(data(text).map(d => d['@type'])).toEqual([
        'WebSite',
        'SportsOrganization',
      ]);
      for (const [path, to] of [
        ['/home', '/'],
        ['/home/', '/'],
        ['/home?utm_source=x', '/?utm_source=x'],
      ]) {
        const moved = await get(path).expect(301);
        expect(moved.headers.location).toBe(to);
      }
    });

    it('a filter stays in the shared link and is not a page to find; a mark of a campaign is dropped', async () => {
      const filtered = await get('/stats?season=23-24&utm_source=x').expect(
        200,
      );
      expect(canonical(filtered.text)).toBe(`${SITE}/stats?season=23-24`);
      expect(tag(filtered.text, 'robots')).toMatch(/^noindex/);

      const marked = await get('/stats?utm_source=x&fbclid=1').expect(200);
      expect(canonical(marked.text)).toBe(`${SITE}/stats`);
      expect(tag(marked.text, 'robots')).toMatch(/^index/);
    });

    it('a comparison is called by its two people', async () => {
      const { text } = await get(`/compare?a=${ids[0]}&b=${ids[1]}`);
      expect(title(text)).toBe('Ivan Bērziņš vs Pavel S. · SFL');
      expect(title((await get('/compare?a=1')).text)).toBe(
        'Compare players · SFL',
      );
    });

    it('personal pages are never found, and their address is not repeated', async () => {
      for (const path of [
        '/sign-in?back=/x',
        '/admin/games',
        '/profile',
        '/connect/one-day-token',
        `/games/edit/${SEASON}/4`,
      ]) {
        const { text } = await get(path).expect(200);
        expect(tag(text, 'robots'), path).toMatch(/^noindex/);
        expect(canonical(text), path).toBeUndefined();
        expect(text).not.toContain('one-day-token');
        // The link in a chat still looks like the league
        expect(tag(text, 'og:image')).toBe(`${SITE}/rest/previews/default`);
      }
    });

    it('a page closed for guests tells nothing, its picture and its place in the sitemap go too', async () => {
      const path = `/games/details/${SEASON}/3`;
      await flag('FF_PUBLIC_PAGE_GAME', false);
      try {
        const { text } = await get(path).expect(200);
        expect(title(text)).toBe('SFL · Amateur football league');
        expect(tag(text, 'robots')).toMatch(/^noindex/);
        await get(`/rest/previews/games/${SEASON}/3`).expect(404);
        expect((await get('/sitemap.xml')).text).not.toContain(path);
      } finally {
        await flag('FF_PUBLIC_PAGE_GAME', true);
      }
    });

    it('a tag has its page; an old address moves for good', async () => {
      await t
        .api()
        .put(`/rest/games/${gameId}/tags`)
        .set('Authorization', bearer(t))
        .send({ labels: ['Derby'] })
        .expect(200);
      const { text } = await get('/tags/derby').expect(200);
      expect(title(text)).toBe('#derby · SFL');
      expect((await get('/sitemap.xml')).text).toContain(`${SITE}/tags/derby<`);
      await get('/tags/s98-99-7').expect(404);

      const moved = await get('/symbols').expect(301);
      expect(moved.headers.location).toBe('/rules/symbols');
    });

    it('sitemap.xml lists the open pages, published games and players with games', async () => {
      const res = await get('/sitemap.xml').expect(200);
      expect(res.headers['content-type']).toMatch(/xml/);
      const urls = [...res.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
      expect(urls).toContain(`${SITE}/`);
      expect(urls).toContain(`${SITE}/stats`);
      expect(urls).toContain(`${SITE}/games/details/${SEASON}/3`);
      expect(urls).toContain(`${SITE}/players/${ids[0]}`);
      expect(urls).not.toContain(`${SITE}/games/details/${SEASON}/4`);
      expect(urls).not.toContain(`${SITE}/players/${idle}`);
      expect(urls.join()).not.toMatch(/admin|profile|sign-in|connect|states/);
    });

    it('robots.txt leads to the sitemap and lets a bot draw the page', async () => {
      const { text } = await get('/robots.txt').expect(200);
      expect(text).toContain(`Sitemap: ${SITE}/sitemap.xml`);
      expect(text).not.toMatch(/Disallow: \/(rest\/?)?$/m);
    });

    it.each([
      ['the league', () => '/rest/previews/default'],
      ['a game', () => `/rest/previews/games/${SEASON}/3`],
      ['a player', () => `/rest/previews/players/${ids[0]}`],
    ])(
      'the picture of %s is a PNG 1200 × 630, kept by its ETag',
      async (_n, path) => {
        const res = await get(path()).expect(200);
        expect(res.headers['content-type']).toBe('image/png');
        expect(res.headers['cache-control']).toBe('public, max-age=3600');
        expect(await sharp(res.body).metadata()).toMatchObject({
          format: 'png',
          width: 1200,
          height: 630,
        });
        // WhatsApp leaves out a heavy picture
        expect(res.body.length).toBeLessThan(300_000);
        await get(path()).set('If-None-Match', res.headers.etag).expect(304);
      },
    );

    it('a new score makes a new address of the picture', async () => {
      const image = async () =>
        tag((await get(`/games/details/${SEASON}/3`)).text, 'og:image');
      const before = await image();
      const games = t.model('Game');
      await games.updateOne(
        { _id: gameId },
        { $set: { 'metadata.scoreFirstDraft': 5 } },
      );
      fresh();
      expect(await image()).not.toBe(before);
    });

    it('a game published a moment ago is found though the copy is older', async () => {
      const now = Date.now();
      await get(`/games/details/${SEASON}/3`).expect(200);
      await postGame(t, gameBody(ids, { season: SEASON, number: 5 }));
      vi.spyOn(Date, 'now').mockReturnValue(now + 30_000);
      await get(`/games/details/${SEASON}/5`).expect(200);
    });

    it('a failed read does not close the site', async () => {
      vi.spyOn(PublicLeague.prototype, 'copy').mockRejectedValue(
        new Error('no'),
      );
      const { text } = await get(`/games/details/${SEASON}/3`).expect(200);
      expect(text).toContain('<sfl-root>');
      expect(title(text)).toBe('SFL · Amateur football league');
    });
  },
);
