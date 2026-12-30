import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GAME_HOURS } from '@sfl/domain';
import { flagsOfPage, pageOf, type PagePath } from '@sfl/schemas';
import sharp from 'sharp';
import { siteUrl } from 'src/shared/utils/client-url';

import { FeaturesService } from '../features/features.service';
import { TagsService } from '../tags/tags.service';
import { renderHead, withHead, type PageHead } from './page-head';
import { defaultSvg, gameSvg, playerSvg } from './preview-svg';
import {
  PublicLeague,
  type PublicGame,
  type PublicPlayer,
} from './public-league';
import {
  branded,
  isPrivate,
  LEAGUE,
  MOVED,
  PAGE_TEXTS,
  type PageText,
} from './site-pages';
import { gameText, playerText, scoreText } from './texts';

const PREVIEWS = '/rest/previews';
/** Pictures kept in memory: some 30 KB each. */
const PICTURES_KEPT = 200;
/** The page itself is worth more than its head: a slow database does not hold it. */
const HEAD_WAIT_MS = 1_500;
/** What a campaign or a social network adds to a link: the page is the same. */
const TRACKING = /^(utm_\w+|fbclid|gclid|yclid|igshid|mc_\w+|ref)$/;
const MAX_QUERY = 500;

const LEAGUE_PICTURE = {
  path: `${PREVIEWS}/default`,
  alt: 'SFL, amateur football league',
};

export interface Page {
  status: 200 | 404;
  head: PageHead;
}
export type Answer =
  { status: 200 | 404; html: string } | { status: 301; location: string };

/** Where the league plays, for the data of a game: Google refuses an event without it (S10.232). */
const [area, city, country] = GAME_HOURS?.place.split(', ') ?? [];
const PLACE = area && {
  location: {
    '@type': 'Place',
    name: area,
    address: {
      '@type': 'PostalAddress',
      addressLocality: city,
      addressCountry: country,
    },
  },
};

const hashOf = (text: string) =>
  createHash('sha256').update(text).digest('hex').slice(0, 16);

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The head of every page for bots, which run no script, and the pictures of the links (S10.78). */
@Injectable()
export class PreviewsService {
  private readonly logger = new Logger(PreviewsService.name);
  private readonly pictures = new Map<string, Promise<Buffer>>();
  private html: Promise<string> | null = null;
  /** The page of the build; only the image has it, the dev server of the client has its own. */
  indexFile = join(__dirname, '../../..', 'public/index.html');

  constructor(
    private readonly config: ConfigService,
    private readonly features: FeaturesService,
    private readonly league: PublicLeague,
    private readonly tags: TagsService,
  ) {}

  private get site() {
    return siteUrl(this.config);
  }

  /** The page of the site at this address, or null when there is no build of the client here. */
  async answer(path: string, query = ''): Promise<Answer | null> {
    // One address for one page
    const clean = path.replace(/\/+$/, '') || '/';
    if (MOVED[clean])
      return {
        status: 301,
        location: MOVED[clean] + (query ? `?${query}` : ''),
      };
    const html = await this.index();
    if (html === null) return null;
    const { status, head } = await this.pageInTime(clean, query);
    return { status, html: withHead(html, renderHead(head, this.site)) };
  }

  private async pageInTime(path: string, query: string): Promise<Page> {
    let timer: NodeJS.Timeout;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error('The database is slow')),
        HEAD_WAIT_MS,
      );
    });
    try {
      return await Promise.race([this.page(path, query), late]);
    } catch (error) {
      this.logger.warn(`The head of a page is not made: ${String(error)}`);
      // Nothing is said about the address: the next visit of a bot corrects it
      return { status: 200, head: { ...this.plain(LEAGUE), index: true } };
    } finally {
      clearTimeout(timer!);
    }
  }

  async page(path: string, query = ''): Promise<Page> {
    if (path === '/') {
      return this.shown('/', query, LEAGUE, { jsonLd: this.aboutLeague() });
    }
    const closed: Page = { status: 200, head: this.plain(LEAGUE) };
    if (isPrivate(path)) return closed;
    const page = pageOf(path);
    if (!page) return this.missing();
    const text = PAGE_TEXTS[page as keyof typeof PAGE_TEXTS];
    if (!text || !(await this.isOpen(path))) return closed;
    return await this.publicPage(page, path, query, text);
  }

  private async publicPage(
    page: PagePath,
    path: string,
    query: string,
    text: PageText,
  ): Promise<Page> {
    const parts = path.split('/');
    switch (page) {
      case '/games/details/:season/:number': {
        const game = await this.gameAt(parts[3], parts[4]);
        return game ? this.gamePage(game, path, query) : this.missing();
      }
      case '/players/:id': {
        const player = await this.league.player(parts[2]);
        return player ? this.playerPage(player, path, query) : this.missing();
      }
      case '/tags/:slug': {
        const slug = decoded(parts[2]).toLowerCase();
        const tag =
          (await this.tags.list(false)).find(
            t => t.slug === slug || t.aliases.includes(slug),
          ) ?? (await this.tags.ownTag(slug));
        if (!tag) return this.missing();
        return this.shown(
          `/tags/${encodeURIComponent(tag.slug)}`,
          query,
          branded({
            title: `#${tag.label}`,
            description:
              tag.description ||
              `Games, players and photos of the SFL amateur football league with the tag #${tag.label}.`,
          }),
          { trail: [['Tags', '/tags']] },
        );
      }
      case '/compare':
        return this.shown(
          path,
          query,
          branded((await this.pairText(query)) ?? text),
        );
      default:
        return this.shown(path, query, branded(text));
    }
  }

  private gamePage(game: PublicGame, path: string, query: string): Page {
    const teams = game.teams.map(team => ({
      '@type': 'SportsTeam',
      name: team.name,
    }));
    const text = branded(gameText(game));
    const picture = {
      path: `${PREVIEWS}/games/${game.season}/${game.number}?v=${hashOf(gameSvg(game))}`,
      alt: scoreText(game),
    };
    return this.shown(path, query, text, {
      type: 'article',
      picture,
      trail: [['Games', '/games']],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'SportsEvent',
          name: scoreText(game),
          description: text.description,
          startDate: game.day,
          sport: 'Football',
          url: this.site + path,
          image: this.site + picture.path,
          organizer: this.organization(),
          eventStatus: 'https://schema.org/EventScheduled',
          ...PLACE,
          competitor: teams,
          performer: teams,
        },
      ],
    });
  }

  private playerPage(player: PublicPlayer, path: string, query: string): Page {
    const text = branded(playerText(player));
    const picture = {
      path: `${PREVIEWS}/players/${player.id}?v=${hashOf(playerSvg(player))}`,
      alt: `${player.name}, SFL`,
    };
    return this.shown(path, query, text, {
      // A person without a game says nothing to a stranger, and one who has left asked for it
      index: isWorthFinding(player),
      type: 'profile',
      picture,
      trail: [['Players', '/players']],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: this.site + path,
          mainEntity: {
            '@type': 'Person',
            name: player.name,
            url: this.site + path,
            memberOf: this.organization(),
          },
        },
      ],
    });
  }

  /** `Copy link` of the comparison keeps the two people in the address (S10.223). */
  private async pairText(query: string): Promise<PageText | null> {
    const params = new URLSearchParams(query);
    if (!params.get('a') || !params.get('b')) return null;
    const [a, b] = await Promise.all(
      ['a', 'b'].map(side => this.league.player(params.get(side)!)),
    );
    return a && b
      ? {
          title: `${a.name} vs ${b.name}`,
          description: `${a.name} and ${b.name} side by side: goals, assists, wins, form and games against each other in the SFL amateur football league.`,
        }
      : null;
  }

  /** A page for everybody. A filter in the address stays in the link but is not a page to find. */
  private shown(
    path: string,
    query: string,
    text: PageText,
    more: Partial<PageHead> & { trail?: [string, string][] } = {},
  ): Page {
    const { trail = [], jsonLd = [], index = true, ...rest } = more;
    const kept = [...new URLSearchParams(query.slice(0, MAX_QUERY))].filter(
      ([key]) => !TRACKING.test(key),
    );
    const search = new URLSearchParams(kept).toString();
    return {
      status: 200,
      head: {
        ...text,
        type: 'website',
        picture: LEAGUE_PICTURE,
        ...rest,
        path: search ? `${path}?${search}` : path,
        index: index && !search,
        jsonLd:
          path === '/'
            ? jsonLd
            : [
                ...jsonLd,
                this.breadcrumbs([
                  ['SFL', '/'],
                  ...trail,
                  [text.title.replace(/ · SFL$/, ''), path],
                ]),
              ],
      },
    };
  }

  private plain(text: PageText): PageHead {
    return {
      ...text,
      index: false,
      type: 'website',
      picture: LEAGUE_PICTURE,
      jsonLd: [],
    };
  }

  /** The same for a draft and for a game that never was: an address tells nothing. */
  private missing(): Page {
    return {
      status: 404,
      head: this.plain({ ...LEAGUE, title: 'Not found · SFL' }),
    };
  }

  private async isOpen(path: string) {
    const { on } = await this.features.seenBy([]);
    return flagsOfPage(path).every(flag => on.includes(flag));
  }

  private async gameAt(season: string, number: string) {
    return /^\d{4}$/.test(season) && /^\d{1,2}$/.test(number)
      ? await this.league.game(Number(season), Number(number))
      : undefined;
  }

  private organization() {
    return {
      '@type': 'SportsOrganization',
      name: 'SFL',
      url: `${this.site}/`,
    };
  }

  private aboutLeague() {
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'SFL',
        alternateName: 'SFL amateur football league',
        url: `${this.site}/`,
      },
      {
        '@context': 'https://schema.org',
        ...this.organization(),
        description: LEAGUE.description,
        sport: 'Football',
      },
    ];
  }

  private breadcrumbs(trail: [string, string][]) {
    return {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(([name, path], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item: this.site + path,
      })),
    };
  }

  // ---- the files a search engine asks for

  robots(): string {
    return [
      'User-agent: *',
      // The rest of /rest stays open: a search engine draws the page with its data
      'Disallow: /rest/auth/',
      '',
      `Sitemap: ${this.site}/sitemap.xml`,
      '',
    ].join('\n');
  }

  async sitemap(): Promise<string> {
    const urls: { path: string; changed?: string }[] = [{ path: '/' }];
    for (const [path, text] of Object.entries(PAGE_TEXTS)) {
      if (text && !path.includes(':') && (await this.isOpen(path)))
        urls.push({ path });
    }
    const { games, players } = await this.league.copy();
    if (await this.isOpen('/games/details/1/1')) {
      for (const g of games.values())
        urls.push({
          path: `/games/details/${g.season}/${g.number}`,
          changed: g.changedAt,
        });
    }
    if (await this.isOpen('/players/1')) {
      for (const p of players.values())
        if (isWorthFinding(p)) urls.push({ path: `/players/${p.id}` });
    }
    if (await this.isOpen('/tags/1')) {
      for (const tag of await this.tags.list(false))
        urls.push({ path: `/tags/${encodeURIComponent(tag.slug)}` });
    }
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        ({ path, changed }) =>
          `  <url><loc>${escapeXml(this.site + path)}</loc>${changed ? `<lastmod>${changed}</lastmod>` : ''}</url>`,
      ),
      '</urlset>',
      '',
    ].join('\n');
  }

  // ---- the pictures

  picture(svg: string): { etag: string; png: () => Promise<Buffer> } {
    const key = hashOf(svg);
    return { etag: `"${key}"`, png: () => this.drawn(key, svg) };
  }

  leaguePicture() {
    return this.picture(defaultSvg());
  }

  async gamePicture(season: string, number: string) {
    const game =
      (await this.isOpen('/games/details/1/1')) &&
      (await this.gameAt(season, number));
    if (!game) throw new NotFoundException();
    return this.picture(gameSvg(game));
  }

  async playerPicture(id: string) {
    const player =
      (await this.isOpen('/players/1')) && (await this.league.player(id));
    if (!player) throw new NotFoundException();
    return this.picture(playerSvg(player));
  }

  private drawn(key: string, svg: string): Promise<Buffer> {
    const kept = this.pictures.get(key);
    if (kept) return kept;
    // The fonts of the site: the image of the server has none of its own
    process.env.FONTCONFIG_FILE ??= join(
      __dirname,
      '../../..',
      'assets/fonts/fonts.conf',
    );
    const png = sharp(Buffer.from(svg)).png({ palette: true }).toBuffer();
    this.pictures.set(key, png);
    png.catch(() => this.pictures.delete(key));
    if (this.pictures.size > PICTURES_KEPT)
      this.pictures.delete(this.pictures.keys().next().value!);
    return png;
  }

  private index(): Promise<string | null> {
    this.html ??= readFile(this.indexFile, 'utf8');
    return this.html.catch(() => {
      this.html = null;
      return null;
    });
  }
}

const isWorthFinding = (player: PublicPlayer) =>
  player.games > 0 && !player.name.startsWith('Former player');

function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return '';
  }
}
