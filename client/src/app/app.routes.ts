import { inject } from '@angular/core';
import { Router, type Params, type Routes } from '@angular/router';
import {
  adminHomeGuard,
  authGuard,
  permissionGuard,
  roleGuard,
  staffGuard,
} from './admin.guard';
import { pageGuard } from './feature.guard';
import { canLeaveGuard } from '@shared/lib/can-leave';

/**
 * Routes of the "Табло" design. The pages marked DUMMY (see `@shared/config/feature-flags`)
 * show made up data. The working pages with real data are kept under `/legacy/*` until
 * every design block is wired to its store.
 */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'home',
  },
  {
    path: 'home',
    title: 'Home',
    loadComponent: () => import('@pages/home').then(m => m.HomeComponent),
  },
  {
    path: 'sign-in',
    title: 'Sign In',
    loadComponent: () =>
      import('@pages/auth-sign-in').then(c => c.SignInPageComponent),
  },

  // ---- players
  {
    path: 'players',
    title: 'Players',
    children: [
      {
        path: '',
        // On the list only: the page of a player has a flag of its own (S10.153)
        canActivate: [pageGuard('/players')],
        loadComponent: () =>
          import('@pages/players-board').then(c => c.PlayersBoardPageComponent),
      },
      {
        path: ':id',
        title: 'Player',
        canActivate: [pageGuard('/players/:id')],
        loadComponent: () =>
          import('@pages/player-board').then(c => c.PlayerBoardPageComponent),
      },
    ],
  },
  {
    path: 'stats',
    title: 'Statistics',
    canActivate: [pageGuard('/stats')],
    loadComponent: () =>
      import('@pages/players-board').then(c => c.StatsBoardPageComponent),
  },
  {
    path: 'captains',
    title: 'Captains',
    canActivate: [pageGuard('/captains')],
    loadComponent: () =>
      import('@pages/captains-board').then(c => c.CaptainsBoardPageComponent),
  },

  // ---- games
  {
    path: 'games',
    title: 'Games',
    children: [
      {
        path: '',
        // On the list only: the page of a game has a flag of its own (S10.170)
        canActivate: [pageGuard('/games')],
        loadComponent: () =>
          import('@pages/games-board').then(c => c.GamesBoardPageComponent),
      },
      // The classic form is gone: old bookmarks open the wizard of the admin area
      { path: 'create', redirectTo: '/admin/wizard' },
      {
        path: 'edit/:season/:number',
        redirectTo: '/admin/wizard/:season/:number',
      },
      {
        path: 'details/:season/:number',
        title: 'Game',
        canActivate: [pageGuard('/games/details/:season/:number')],
        loadComponent: () =>
          import('@pages/game-board').then(c => c.GameBoardPageComponent),
      },
    ],
  },

  // ---- league
  {
    path: 'seasons',
    canActivate: [pageGuard('/seasons')],
    title: 'Seasons',
    loadComponent: () =>
      import('@pages/league').then(c => c.SeasonsPageComponent),
  },
  {
    path: 'calendar',
    canActivate: [pageGuard('/calendar')],
    title: 'Calendar',
    loadComponent: () =>
      import('@pages/league').then(c => c.CalendarPageComponent),
  },
  {
    path: 'history',
    canActivate: [pageGuard('/history')],
    title: 'History',
    loadComponent: () =>
      import('@pages/league').then(c => c.HistoryPageComponent),
  },
  {
    path: 'privacy',
    canActivate: [pageGuard('/privacy')],
    title: 'Privacy',
    loadComponent: () =>
      import('@pages/league').then(c => c.PrivacyPageComponent),
  },
  {
    path: 'releases',
    title: 'Release notes',
    canActivate: [pageGuard('/releases')],
    loadComponent: () =>
      import('@pages/league').then(c => c.ReleasesPageComponent),
  },
  {
    path: 'states',
    canActivate: [pageGuard('/states')],
    title: 'States',
    loadComponent: () =>
      import('@pages/league').then(c => c.StatesPageComponent),
  },
  {
    path: 'media',
    title: 'Photo and video',
    canActivate: [pageGuard('/media')],
    loadComponent: () => import('@pages/media').then(c => c.MediaPageComponent),
  },
  {
    path: 'tags',
    title: 'Tags',
    canActivate: [pageGuard('/tags')],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('@pages/tags').then(c => c.TagMapPageComponent),
      },
      {
        path: ':slug',
        title: 'Tag',
        loadComponent: () =>
          import('@pages/tags').then(c => c.TagPageComponent),
      },
    ],
  },

  // ---- rules
  {
    path: 'rules/symbols',
    canActivate: [pageGuard('/rules/symbols')],
    title: 'Symbols',
    loadComponent: () =>
      import('@pages/rules-hub').then(c => c.SymbolsPageComponent),
  },
  {
    path: 'rules',
    canActivate: [pageGuard('/rules')],
    title: 'Codex',
    loadComponent: () =>
      import('@pages/rules-hub').then(c => c.RulesPageComponent),
  },
  {
    path: 'vote',
    canActivate: [pageGuard('/vote')],
    title: 'Vote',
    loadComponent: () =>
      import('@pages/rules-hub').then(c => c.VotePageComponent),
  },
  {
    path: 'suggest',
    canActivate: [pageGuard('/suggest')],
    title: 'Proposal or complaint',
    loadComponent: () =>
      import('@pages/rules-hub').then(c => c.SuggestPageComponent),
  },
  {
    path: 'scoring',
    canActivate: [pageGuard('/scoring')],
    title: 'How points work',
    loadComponent: () =>
      import('@pages/rules-hub').then(c => c.ScoringPageComponent),
  },
  // The old address of the symbols (before S10.113): links keep working
  { path: 'symbols', redirectTo: 'rules/symbols', pathMatch: 'full' },
  // Before `compare` and out of it: this page has a flag of its own (S10.70)
  {
    path: 'compare/systems',
    title: 'Compare systems',
    canActivate: [pageGuard('/compare/systems')],
    loadComponent: () =>
      import('@pages/compare').then(c => c.CompareSystemsPageComponent),
  },
  {
    path: 'compare',
    title: 'Compare',
    canActivate: [pageGuard('/compare')],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('@pages/compare').then(c => c.ComparePeoplePageComponent),
      },
    ],
  },

  // ---- account
  {
    path: 'profile',
    canActivate: [pageGuard('/profile')],
    title: 'My profile',
    loadComponent: () =>
      import('@pages/profile').then(c => c.ProfilePageComponent),
  },
  {
    path: 'notifications',
    // Of the signed-in person only (S10.159)
    canActivate: [pageGuard('/notifications'), roleGuard('USER')],
    title: 'Notifications',
    loadComponent: () =>
      import('@pages/notifications').then(c => c.NotificationsPageComponent),
  },
  // Google sends a new person here when registration is open (S8.20)
  {
    path: 'register',
    title: 'Create your account',
    canActivate: [pageGuard('/register')],
    loadComponent: () =>
      import('@pages/register').then(c => c.RegisterPageComponent),
  },
  {
    path: 'connect',
    title: 'Connect account',
    canActivate: [pageGuard('/connect')],
    loadComponent: () =>
      import('@pages/connect').then(c => c.ConnectPageComponent),
  },
  // The one-day link of an admin, and the two places the API sends the browser back to (S8.13)
  {
    path: 'connect/failed',
    canActivate: [pageGuard('/connect/failed')],
    title: 'Connect account',
    data: { result: 'failed' },
    loadComponent: () =>
      import('@pages/connect').then(c => c.ConnectInvitationPageComponent),
  },
  {
    path: 'connect/:token',
    canActivate: [pageGuard('/connect/:token')],
    title: 'Connect account',
    loadComponent: () =>
      import('@pages/connect').then(c => c.ConnectInvitationPageComponent),
  },
  {
    path: 'connected',
    canActivate: [pageGuard('/connected')],
    title: 'Connected',
    data: { result: 'connected' },
    loadComponent: () =>
      import('@pages/connect').then(c => c.ConnectInvitationPageComponent),
  },

  // ---- admin
  {
    path: 'admin',
    title: 'Dashboard',
    canActivate: [staffGuard],
    loadComponent: () =>
      import('@pages/admin').then(c => c.AdminLayoutComponent),
    children: [
      {
        path: '',
        canActivate: [adminHomeGuard],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminDashboardPageComponent),
      },
      {
        path: 'wizard',
        title: 'New game',
        canActivate: [
          permissionGuard('games.edit'),
          pageGuard('/admin/wizard'),
        ],
        // Changes that cannot be saved are not lost silently (S10.144)
        canDeactivate: [canLeaveGuard],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminWizardPageComponent),
      },
      {
        path: 'wizard/:season/:number',
        title: 'Edit game',
        // Who only checks games opens a saved one too, read only (S10.157)
        canActivate: [
          permissionGuard('games.edit', 'games.confirm'),
          pageGuard('/admin/wizard/:season/:number'),
        ],
        // Changes that cannot be saved are not lost silently (S10.144)
        canDeactivate: [canLeaveGuard],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminWizardPageComponent),
      },
      // Games: one page, the view is `?view=calendar|cards`, the filter `?show=` (S10.120)
      {
        path: 'games',
        title: 'Games',
        canActivate: [pageGuard('/admin/games')],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminGamesPageComponent),
      },
      // The old addresses of Games on review and Missing games open the cards with their filter
      ...[
        ['review', 'review'],
        ['missing', 'missing'],
        ['confirm', 'confirm'],
        ['confirm/mine', 'mine'],
        ['review/mine', 'mine'],
        ['review/confirm', 'confirm'],
      ].map(([path, show]) => ({
        path,
        pathMatch: 'full' as const,
        redirectTo: ({ queryParams }: { queryParams: Params }) =>
          inject(Router).createUrlTree(['/admin/games'], {
            queryParams: {
              view: 'cards',
              show: path === 'review' ? (queryParams['show'] ?? show) : show,
            },
          }),
      })),
      {
        path: 'season-close',
        title: 'Close season',
        canActivate: [
          permissionGuard('season.close'),
          pageGuard('/admin/season-close'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminSeasonClosePageComponent),
      },
      {
        path: 'process',
        title: 'Process games',
        canActivate: [
          permissionGuard('games.missing'),
          pageGuard('/admin/process'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminProcessPageComponent),
      },
      {
        path: 'process/:season/:number',
        title: 'Old game: note',
        canActivate: [
          permissionGuard('games.edit'),
          pageGuard('/admin/process/:season/:number'),
        ],
        canDeactivate: [canLeaveGuard],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminProcessNotePageComponent),
      },
      {
        path: 'players',
        title: 'Players',
        canActivate: [
          permissionGuard('players.edit'),
          pageGuard('/admin/players'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminPlayersPageComponent),
      },
      {
        path: 'players/new',
        title: 'New player',
        canActivate: [
          permissionGuard('players.edit'),
          pageGuard('/admin/players/new'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminNewPlayerPageComponent),
      },
      {
        path: 'players/:id',
        title: 'Player',
        canActivate: [
          permissionGuard('players.edit'),
          pageGuard('/admin/players/:id'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminPlayerPageComponent),
      },
      {
        path: 'connect',
        title: 'Connect accounts',
        canActivate: [
          permissionGuard('players.edit'),
          pageGuard('/admin/connect'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminConnectPageComponent),
      },
      {
        path: 'users',
        title: 'Users and access',
        canActivate: [
          permissionGuard('users.roles'),
          pageGuard('/admin/users'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminUsersPageComponent),
      },
      {
        path: 'users/:id',
        title: 'Account',
        canActivate: [
          permissionGuard('users.roles'),
          pageGuard('/admin/users/:id'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminUserProfilePageComponent),
      },
      {
        path: 'permissions',
        title: 'Roles and permissions',
        canActivate: [
          permissionGuard('permissions.manage'),
          pageGuard('/admin/permissions'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminPermissionsPageComponent),
      },
      {
        path: 'features',
        title: 'Feature flags',
        canActivate: [
          permissionGuard('permissions.manage'),
          pageGuard('/admin/features'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminFeaturesPageComponent),
      },
      {
        path: 'schedule',
        title: 'Schedule',
        canActivate: [
          permissionGuard('games.missing'),
          pageGuard('/admin/schedule'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminSchedulePageComponent),
      },
      {
        path: 'claims',
        title: 'Player claims',
        canActivate: [
          permissionGuard('claims.answer'),
          pageGuard('/admin/claims'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminClaimsPageComponent),
      },
      {
        path: 'comments',
        title: 'Comments',
        canActivate: [
          permissionGuard('comments.moderate'),
          pageGuard('/admin/comments'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminCommentsPageComponent),
      },
      {
        path: 'tags',
        title: 'Tags',
        canActivate: [permissionGuard('tags.manage'), pageGuard('/admin/tags')],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminTagsPageComponent),
      },
      {
        path: 'media',
        title: 'Media',
        canActivate: [
          permissionGuard('media.manage'),
          pageGuard('/admin/media'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminMediaPageComponent),
      },
      {
        path: 'server',
        title: 'Server',
        canActivate: [
          permissionGuard('server.read'),
          pageGuard('/admin/server'),
        ],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminServerPageComponent),
      },
      {
        path: 'releases',
        title: 'Releases',
        canActivate: [authGuard, pageGuard('/admin/releases')],
        loadComponent: () =>
          import('@pages/admin').then(c => c.AdminReleasesPageComponent),
      },
    ],
  },

  // ---- legacy pages with real data (Material) until the design blocks are wired
  {
    path: 'legacy',
    canActivate: [pageGuard('/legacy')],
    children: [
      {
        path: 'games',
        loadComponent: () =>
          import('@pages/game-list').then(c => c.GamesPageComponent),
      },
      {
        path: 'games/:season/:number',
        loadComponent: () =>
          import('@pages/game-details').then(c => c.GamePageDetailsComponent),
      },
      {
        path: 'players',
        loadComponent: () =>
          import('@pages/player-list').then(c => c.PlayersMainPageComponent),
      },
      {
        path: 'players/:id',
        loadComponent: () =>
          import('@pages/player-details').then(
            c => c.PlayerDetailsPageComponent,
          ),
      },
    ],
  },

  {
    path: '**',
    title: 'Not found',
    loadComponent: () =>
      import('@pages/league').then(c => c.NotFoundPageComponent),
  },
];
