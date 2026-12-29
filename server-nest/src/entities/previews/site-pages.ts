import type { PagePath } from '@sfl/schemas';

type SitePath = Exclude<PagePath, `/admin${string}`>;

/** The title and the description of a page for a search engine and a messenger. */
export interface PageText {
  title: string;
  description: string;
}

export const LEAGUE: PageText = {
  title: 'SFL · Amateur football league',
  description:
    'An amateur football league that plays every Saturday, in any weather. Results, players, captains, ratings and the history of the league.',
};

/**
 * Every page of the site outside the admin area, as `PAGE_FLAGS` lists them: a new page does not
 * compile without a decision here. `null`: personal or technical, never in a search engine.
 * A page of one game, player or tag makes its own text, this one stays for the rest.
 */
export const PAGE_TEXTS: Record<SitePath, PageText | null> = {
  '/games': {
    title: 'Games and scores',
    description:
      'All games of the SFL amateur football league by season: scores, teams, scorers and the best players.',
  },
  '/games/details/:season/:number': LEAGUE,
  '/players': {
    title: 'Players',
    description:
      'Everyone who plays in the SFL amateur football league: games, goals, assists and places in the ranking.',
  },
  '/players/:id': LEAGUE,
  '/stats': {
    title: 'Player statistics',
    description:
      'The table of the players of SFL: points, goals, assists, wins and MVP awards by season and for the whole career.',
  },
  '/captains': {
    title: 'Captains',
    description:
      'How the teams of each SFL captain play: wins, draws, defeats, goals and head to head games.',
  },
  '/seasons': {
    title: 'Seasons',
    description: 'The winners and awards of every season of SFL.',
  },
  '/calendar': {
    title: 'Calendar',
    description:
      'The Saturdays of the season of SFL: played games and games ahead.',
  },
  '/history': {
    title: 'History',
    description:
      'How the SFL amateur football league began and what it became.',
  },
  '/privacy': {
    title: 'Privacy',
    description:
      'What the site of SFL keeps about people and how to change it.',
  },
  '/releases': {
    title: 'What is new',
    description: 'What is new on the site of SFL and what comes next.',
  },
  '/states': null,
  '/media': {
    title: 'Photo and video',
    description: 'Albums of the games of the SFL amateur football league.',
  },
  '/tags': {
    title: 'Tags',
    description: 'Games, players and photos of SFL by topic.',
  },
  '/tags/:slug': LEAGUE,
  '/rules/symbols': {
    title: 'Symbols',
    description: 'Every icon and mark on the site of SFL and what it means.',
  },
  '/rules': {
    title: 'Codex: the rules of the game',
    description:
      'How the SFL amateur football league plays: teams, captains, halves, goals and fair play.',
  },
  '/vote': {
    title: 'Vote',
    description: 'New rules of SFL, decided together.',
  },
  '/suggest': {
    title: 'Proposal or complaint',
    description: 'Suggest something to SFL or complain, also without a name.',
  },
  '/scoring': {
    title: 'How points work',
    description:
      'How a player of SFL earns points: both scoring systems with examples.',
  },
  '/compare/systems': {
    title: 'Compare scoring systems',
    description:
      'The two scoring systems of SFL side by side, with a calculator of points.',
  },
  '/compare': {
    title: 'Compare players',
    description:
      'Two players or captains of SFL side by side: goals, assists, wins, form and games against each other.',
  },
  '/profile': null,
  '/notifications': null,
  '/register': null,
  '/connect': null,
  '/connect/failed': null,
  '/connect/:token': null,
  '/connected': null,
};

/** Addresses of the site without flags. `/home` is the page of `/`. */
export const isHome = (path: string) => path === '/' || path === '/home';

/** Sign-in, the admin area and the old addresses that lead into it. */
export const isPrivate = (path: string) =>
  path === '/sign-in' ||
  /^\/admin(\/|$)/.test(path) ||
  /^\/games\/(create|edit\/[^/]+\/[^/]+)$/.test(path);

/** Old addresses of public pages (S10.113). */
export const MOVED: Readonly<Record<string, string>> = {
  '/symbols': '/rules/symbols',
};

export const branded = ({ title, description }: PageText): PageText => ({
  title: title === LEAGUE.title ? title : `${title} · SFL`,
  description,
});
