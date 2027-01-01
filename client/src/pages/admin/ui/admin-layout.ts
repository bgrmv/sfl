import { seasonLabel, type RankedRole } from '@sfl/domain';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import {
  GameService,
  GamesStore,
  MissingGamesStore,
  ProcessQueueStore,
  SeasonStore,
} from '@entities/game';
import { NotificationBellComponent } from '@entities/notification';
import { GameNoteBarComponent } from '@features/game-note';
import { ThemeSwitchComponent } from '@features/theme-switch';
import { PERMISSIONS, type PermissionKey } from '@sfl/schemas';
import { AuthService } from '@shared/auth/auth.service';
import { type FeatureKey } from '@shared/config/feature-flags';
import {
  ADMIN_NAMES,
  FeatureDirective,
  FeatureService,
  IconComponent,
  isPageOn,
  PageDirective,
  PageLinkPipe,
} from '@shared/ui/kit';
import { isOnReview } from '../model/confirm-queue';

/**
 * Admin shell of the design (boards Dashboard, AdminPlayers, ...): a sidebar with counters and
 * the content. The public header and footer are hidden on `/admin` (see AppComponent).
 * LIVE: the count of games to publish and of comments to review. DUMMY (`FF_ADMIN_SIDEBAR_COUNTS`): the other counters.
 */
import { AdminClaimsQueue } from '../model/claims-queue';
import { AdminCommentsQueue } from '../model/comments-queue';
import { SeasonClosingState } from '../model/season-closing';

/** The narrow menu is kept in this browser (S10.134): `collapsed` or nothing. */
export const ADMIN_SIDEBAR_KEY = 'sfl.adminSidebar';

/**
 * What opens a page of the admin: the action it serves (S8.28, the threshold set on
 * Roles and permissions) or, for a page without one, a role. Not listed: ADMIN.
 */
const PAGE_ACCESS: Readonly<Record<string, PermissionKey | RankedRole>> = {
  '/admin': 'MODERATOR',
  '/admin/games': 'MODERATOR',
  '/admin/comments': 'comments.moderate',
  '/admin/tags': 'tags.manage',
  '/admin/media': 'media.manage',
  '/admin/users': 'users.roles',
  '/admin/claims': 'claims.answer',
  '/admin/permissions': 'permissions.manage',
  '/admin/features': 'permissions.manage',
  '/admin/server': 'server.read',
  '/admin/visits': 'visits.read',
  '/admin/backups': 'backups.manage',
  '/admin/wizard': 'games.edit',
  '/admin/process': 'games.missing',
  '/admin/schedule': 'games.missing',
  '/admin/season-close': 'season.close',
  '/admin/players': 'players.edit',
  '/admin/players/new': 'players.edit',
  '/admin/connect': 'players.edit',
};

interface AdminLink {
  readonly label: string;
  readonly href: string;
  /** Only for a page that has none of its own in `PAGE_FLAGS` (Overview). */
  readonly flag?: FeatureKey;
  readonly count: number;
  readonly exact: boolean;
  /** A symbol of the UI kit before the label. */
  readonly icon: string;
  /** The count is shown at 0 too: the queue is empty, not unknown. */
  readonly showZero?: boolean;
  /** What the count counts, for the screen reader: "waiting" by default. */
  readonly countOf?: string;
  /** The heading of the group the link belongs to; its links are shown under it. */
  readonly group?: string;
}

/** The symbol of a group heading: bold and in the accent, above the thin icons of its pages. */
const GROUP_ICONS: Record<string, string> = {
  Games: 'games',
  Players: 'players',
  People: 'people',
  Content: 'content',
  Settings: 'admin',
};

@Component({
  selector: 'sfl-admin-layout',
  imports: [
    FeatureDirective,
    PageDirective,
    PageLinkPipe,
    GameNoteBarComponent,
    IconComponent,
    NgTemplateOutlet,
    NotificationBellComponent,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ThemeSwitchComponent,
  ],
  providers: [
    ADMIN_NAMES,
    GameService,
    GamesStore,
    MissingGamesStore,
    ProcessQueueStore,
  ],
  host: { '(keydown.escape)': 'foldMenu()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      min-height: 100vh;
    }
    aside {
      flex: 0 0 240px;
      flex-grow: 1;
      max-width: 100%;
      background: var(--sfl-surface);
      border-right: 1px solid var(--sfl-border);
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      /* The menu stays in place while the page scrolls (owner 2026-12-19) */
      position: sticky;
      top: 0;
      align-self: flex-start;
      box-sizing: border-box;
      height: 100vh;
      overflow-y: auto;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .collapse {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-muted);
      cursor: pointer;
    }
    .collapse:hover {
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
    }
    .collapse:focus-visible {
      outline: 2px solid var(--sfl-text);
      outline-offset: 2px;
    }
    .phone-menu {
      display: none;
      flex: none;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      margin-left: 8px;
      padding: 0 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-text);
      font: 600 14px var(--sfl-font-body);
      cursor: pointer;
    }
    /* The rail of icons (S10.134): the names stay for the reader and in the tooltip */
    aside.collapsed {
      flex: 0 0 72px;
      flex-grow: 0;
      padding: 16px 12px;
      align-items: center;
    }
    /* The bell stands between the name and the button: the name gives it the room (S10.159) */
    .top.with-bell {
      gap: 0;
    }
    .with-bell .brand {
      flex: 1;
      gap: 8px;
    }
    .with-bell .brand span:last-child {
      font-size: 14px;
      letter-spacing: 0.02em;
    }
    aside.collapsed .top.with-bell {
      gap: 8px;
    }
    aside.collapsed .top {
      flex-direction: column;
    }
    aside.collapsed .brand > span,
    aside.collapsed .label,
    aside.collapsed .group-text {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    aside.collapsed nav {
      width: 100%;
    }
    aside.collapsed .group-label {
      justify-content: center;
      padding: 10px 0 2px;
      border-top: 1px solid var(--sfl-border);
      margin-top: 6px;
    }
    aside.collapsed nav a,
    aside.collapsed .group a {
      position: relative;
      justify-content: center;
      padding: 0;
    }
    aside.collapsed .count {
      position: absolute;
      top: 2px;
      right: 2px;
      min-width: 16px;
      padding: 0 4px;
      font-size: 10px;
      line-height: 16px;
    }
    aside.collapsed .count.zero {
      display: none;
    }
    .logo {
      display: inline-flex;
      flex: none;
      width: 40px;
      height: 40px;
      align-items: center;
      justify-content: center;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      border-radius: var(--sfl-radius);
      font: 700 18px var(--sfl-font-head);
      text-decoration: none;
    }
    .logo:focus-visible {
      outline: 2px solid var(--sfl-text);
      outline-offset: 2px;
    }
    .brand span:last-child {
      font: 600 16px var(--sfl-font-head);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 14px;
      font-weight: 600;
    }
    nav a {
      text-decoration: none;
      display: flex;
      gap: 10px;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
    }
    nav a:hover {
      background: var(--sfl-surface-2);
      text-decoration: none;
    }
    .group {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .group-label {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 14px 12px 4px;
      font-size: var(--sfl-fs-label);
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-text);
    }
    .group-label sfl-icon,
    nav > a sfl-icon {
      color: var(--sfl-accent);
    }
    .group a {
      padding-left: 24px;
      min-height: 40px;
      font-weight: 500;
      color: var(--sfl-muted);
    }
    .group a:hover {
      color: var(--sfl-text);
    }
    .group a sfl-icon {
      opacity: 0.8;
    }
    nav a.active sfl-icon {
      color: inherit;
      opacity: 1;
    }
    nav a.active,
    nav a.active:hover,
    .group a.active:hover {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    nav a .label {
      flex: 1 1 auto;
    }
    .count {
      min-width: 22px;
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .count.zero {
      background: transparent;
      color: var(--sfl-muted);
      box-shadow: inset 0 0 0 1px var(--sfl-border);
    }
    a.active .count {
      background: var(--sfl-on-fill);
      color: var(--sfl-fill);
    }
    .foot sfl-theme-switch {
      margin-top: 8px;
    }
    .foot {
      margin-top: auto;
      font-size: 13px;
      color: var(--sfl-muted);
    }
    .season {
      display: grid;
      gap: 4px;
      padding: 0 12px 12px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .season select {
      min-height: 36px;
      padding: 0 40px 0 8px;
      border-radius: var(--sfl-radius);
      border: 1px solid var(--sfl-border);
      background-color: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 700 14px var(--sfl-font-head);
    }
    .foot a {
      color: var(--sfl-link);
      font-weight: 700;
    }
    main:focus-visible {
      outline: none;
    }
    main {
      flex: 999 1 640px;
      min-width: 0;
      /* The floating note stands beside the page, not over it (S10.40) */
      padding-right: var(--sfl-note-room, 0);
    }
    /* The old games: what is processed now and how many wait (S10.40) */
    .old-games {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-end;
      gap: 8px 16px;
      padding: 10px 20px;
      border-bottom: 1px solid var(--sfl-border);
    }
    .waiting {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
      padding: 0 10px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
      text-decoration: none;
    }
    .waiting:hover {
      border-color: var(--sfl-accent);
      color: var(--sfl-accent);
    }
    @media (max-width: 760px) {
      aside {
        position: static;
        height: auto;
        flex-basis: 100%;
        border-right: 0;
        border-bottom: 1px solid var(--sfl-border);
      }
      nav {
        flex-direction: row;
        flex-wrap: wrap;
      }
      .collapse {
        display: none;
      }
      /* The menu is longer than the screen: the page comes first (S10.209) */
      .phone-menu {
        display: inline-flex;
      }
      aside:not(.phone-open) :is(.season, nav, .foot) {
        display: none;
      }
    }
  `,
  template: `
    <aside
      [class.collapsed]="collapsed()"
      [class.phone-open]="phoneOpen()"
    >
      <div
        class="top"
        [class.with-bell]="bellOn()"
      >
        <div class="brand">
          <a
            class="logo"
            routerLink="/home"
            aria-label="SFL, home"
          >
            SFL
          </a>
          <span>Dashboard</span>
        </div>
        @if (bellOn()) {
          <sfl-notification-bell />
        }
        @if (canCollapse()) {
          <button
            type="button"
            class="collapse"
            aria-controls="admin-nav"
            [attr.aria-expanded]="!collapsed()"
            [attr.aria-label]="collapsed() ? 'Expand menu' : 'Collapse menu'"
            [title]="collapsed() ? 'Expand menu' : 'Collapse menu'"
            (click)="toggleCollapsed()"
          >
            <sfl-icon
              name="menu"
              [size]="20"
            />
          </button>
        }
        <button
          type="button"
          class="phone-menu"
          data-phone-menu
          #menuButton
          aria-controls="admin-nav"
          [attr.aria-expanded]="phoneOpen()"
          (click)="phoneOpen.set(!phoneOpen())"
        >
          <sfl-icon
            name="menu"
            [size]="20"
          />
          Menu
        </button>
      </div>
      @if (!collapsed()) {
        <div class="season">
          <label for="admin-season">Working season</label>
          <select
            id="admin-season"
            class="k-select"
            aria-describedby="admin-season-hint"
            (change)="seasons.select(+$any($event.target).value)"
          >
            <!-- [selected] on the option: a [value] on the select comes before its options and is lost -->
            @for (s of seasons.choices(); track s) {
              <option
                [value]="s"
                [selected]="s === seasons.season()"
              >
                {{ seasonName(s) }}
              </option>
            }
          </select>
          <span id="admin-season-hint">
            Games are made and shown in it; kept until a new season starts.
          </span>
        </div>
      }
      <nav
        id="admin-nav"
        aria-label="Admin"
      >
        @for (s of sections(); track s.key) {
          @if (s.group) {
            <div
              class="group"
              role="group"
              [attr.aria-labelledby]="'nav-' + s.key"
            >
              <span
                class="group-label"
                [id]="'nav-' + s.key"
              >
                <sfl-icon
                  [name]="groupIcon(s.group)"
                  [size]="18"
                  weight="bold"
                />
                <span class="group-text">{{ s.group }}</span>
              </span>
              @for (l of s.links; track l.href) {
                <ng-container
                  *ngTemplateOutlet="item; context: { $implicit: l, sub: true }"
                />
              }
            </div>
          } @else {
            @for (l of s.links; track l.href) {
              <ng-container
                *ngTemplateOutlet="item; context: { $implicit: l }"
              />
            }
          }
        }
        <ng-template
          #item
          let-l
          let-sub="sub"
        >
          <a
            [routerLink]="l.href | sflPage"
            routerLinkActive="active"
            [routerLinkActiveOptions]="{ exact: l.exact }"
            ariaCurrentWhenActive="page"
            [attr.title]="collapsed() ? l.label : null"
          >
            <sfl-icon
              [name]="l.icon"
              [size]="sub ? 16 : 18"
              [weight]="sub ? 'light' : 'bold'"
            />
            <span class="label">{{ l.label }}</span>
            @if (l.count || l.showZero) {
              <span
                class="count"
                [class.zero]="!l.count"
                [attr.aria-label]="
                  l.count
                    ? l.count + ' ' + (l.countOf ?? 'waiting')
                    : 'nothing ' + (l.countOf ?? 'waiting')
                "
              >
                {{ l.count }}
              </span>
            }
          </a>
        </ng-template>
      </nav>
      @if (!collapsed()) {
        <div class="foot">
          Signed in as {{ user()?.name || user()?.email || 'admin' }}
          <br />
          <a routerLink="/home">Open public site</a>
          <sfl-theme-switch *sflFeature="'FF_PUBLIC_SHELL_THEME_SWITCH'" />
        </div>
      }
    </aside>
    <main
      #main
      tabindex="-1"
      class="k-compact"
      [style.--sfl-main-left]="mainLeft() + 'px'"
    >
      @if (processOn()) {
        <div class="old-games">
          <sfl-game-note-bar />
          <a
            *sflPage="'/admin/process'"
            class="waiting"
            routerLink="/admin/process"
            [attr.aria-label]="'Process games, ' + oldGames() + ' waiting'"
            title="Process games"
          >
            <sfl-icon
              name="inbox"
              [size]="20"
            />
            @if (oldGames()) {
              <span
                class="count"
                aria-hidden="true"
              >
                {{ oldGames() }}
              </span>
            }
          </a>
        </div>
      }
      <router-outlet />
    </main>
  `,
})
export class AdminLayoutComponent {
  private readonly games = inject(GamesStore);
  protected readonly seasons = inject(SeasonStore);
  private readonly missingGames = inject(MissingGamesStore);
  protected readonly seasonName = seasonLabel;
  private readonly comments = inject(AdminCommentsQueue);
  private readonly claims = inject(AdminClaimsQueue);
  private readonly closing = inject(SeasonClosingState);
  protected readonly user = inject(AuthService).user;

  private readonly features = inject(FeatureService);
  protected readonly bellOn = computed(() =>
    this.features.isOn('FF_PUBLIC_NOTIFICATIONS'),
  );
  protected readonly canCollapse = computed(() =>
    this.features.isOn('FF_ADMIN_SIDEBAR_COLLAPSE'),
  );
  private readonly rail = signal(
    localStorage.getItem(ADMIN_SIDEBAR_KEY) === 'collapsed',
  );
  /** The rail of icons instead of the wide menu (S10.134), as left in this browser. */
  protected readonly collapsed = computed(
    () => this.canCollapse() && this.rail(),
  );
  /** The menu on a phone: folded, a choice of a page folds it again (S10.209). */
  protected readonly phoneOpen = signal(false);
  private readonly menuButton =
    viewChild.required<ElementRef<HTMLButtonElement>>('menuButton');
  /** Escape: the focus goes back to the button, its link is hidden now. */
  protected foldMenu(): void {
    if (!this.phoneOpen()) return;
    this.phoneOpen.set(false);
    this.menuButton().nativeElement.focus();
  }
  protected toggleCollapsed(): void {
    const next = !this.collapsed();
    this.rail.set(next);
    if (next) localStorage.setItem(ADMIN_SIDEBAR_KEY, 'collapsed');
    else localStorage.removeItem(ADMIN_SIDEBAR_KEY);
  }

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  /** The left edge of main on the screen: the floating panels of a page stand in its corner, not over the menu (owner 2026-12-20). */
  protected readonly mainLeft = signal(0);

  constructor() {
    const destroyRef = inject(DestroyRef);
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe(event => {
        if (event instanceof NavigationEnd) this.phoneOpen.set(false);
      });
    afterNextRender(() => {
      const el = this.main().nativeElement;
      const measure = () =>
        this.mainLeft.set(Math.round(el.getBoundingClientRect().left));
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    this.comments.load();
    if (this.features.isOn('FF_ADMIN_PAGE_CLAIMS')) this.claims.load();
    // The season to work in is the same for the whole staff (S10.140)
    if (
      this.features.isOn('FF_ADMIN_PAGE_SEASON_CLOSE') &&
      this.auth.can('games.confirm')
    )
      this.closing.ensure();
    effect(() => this.games.initGamesStore({ season: this.seasons.season() }));
    // A game saved or a season changed: the missing Saturdays of the page Games are asked again
    effect(() => {
      this.games.gamesEntities();
      if (
        this.auth.can('games.missing') &&
        this.features.isOn('FF_ADMIN_MISSING')
      )
        untracked(() => this.missingGames.load());
      if (this.processOn()) untracked(() => this.queue.load());
    });
  }

  private readonly auth = inject(AuthService);
  private readonly queue = inject(ProcessQueueStore);
  protected readonly processOn = computed(
    () =>
      this.features.isOn('FF_ADMIN_PAGE_PROCESS') &&
      this.auth.can('games.missing'),
  );
  /** The past Saturdays since 2011 that wait for their game (S10.40). */
  protected readonly oldGames = computed(
    () => this.queue.summary()?.waiting ?? 0,
  );
  /** "Games": the drafts on review, as the filter On review of that page counts them. */
  private readonly onReview = computed(
    () => this.games.gamesEntities().filter(isOnReview).length,
  );

  private opens(access: PermissionKey | RankedRole): boolean {
    return access in PERMISSIONS
      ? this.auth.can(access as PermissionKey)
      : this.auth.atLeast(access as RankedRole);
  }

  /** Everyone sees the pages open to the own role. */
  protected readonly links = computed(() =>
    this.allLinks().filter(
      l =>
        (!l.flag || this.features.isOn(l.flag)) &&
        isPageOn(this.features, l.href) &&
        this.opens(PAGE_ACCESS[l.href] ?? 'ADMIN'),
    ),
  );
  protected groupIcon(group: string): string {
    return GROUP_ICONS[group] ?? 'list';
  }

  /** The links in order; the links of one group come together under its heading. */
  protected readonly sections = computed(() => {
    const out: { key: string; group?: string; links: AdminLink[] }[] = [];
    for (const l of this.links()) {
      const last = out[out.length - 1];
      if (l.group && last?.group === l.group) last.links.push(l);
      else out.push({ key: l.group ?? l.href, group: l.group, links: [l] });
    }
    return out;
  });

  private readonly allLinks = computed((): AdminLink[] => [
    {
      label: 'Overview',
      icon: 'score',
      href: '/admin',
      flag: 'FF_ADMIN_PAGE_DASHBOARD',
      count: 0,
      exact: true,
    },
    {
      label: 'New game',
      icon: 'plus',
      href: '/admin/wizard',
      count: 0,
      exact: false,
      group: 'Games',
    },
    // One page in three views; the states and the missing Saturdays are shown in it (S10.120)
    {
      label: 'Games',
      icon: 'list',
      href: '/admin/games',
      count: this.onReview(),
      showZero: true,
      countOf: 'on review',
      exact: true,
      group: 'Games',
    },
    {
      label: 'Schedule',
      icon: 'calendar',
      href: '/admin/schedule',
      count: 0,
      exact: true,
      group: 'Games',
    },
    {
      label: 'Process games',
      icon: 'inbox',
      href: '/admin/process',
      count: this.oldGames(),
      exact: false,
      group: 'Games',
    },
    {
      label: 'Close season',
      icon: 'season',
      href: '/admin/season-close',
      count: this.closing.pending() ? 1 : 0,
      countOf: 'season to close',
      exact: true,
      group: 'Games',
    },
    // Footballers are not accounts: a group of their own (S10.106)
    {
      label: 'Players',
      icon: 'players',
      href: '/admin/players',
      count: 0,
      exact: true,
      group: 'Players',
    },
    {
      label: 'Add player',
      icon: 'plus',
      href: '/admin/players/new',
      count: 0,
      exact: true,
      group: 'Players',
    },
    {
      label: 'Player claims',
      icon: 'user',
      href: '/admin/claims',
      count: this.claims.queue().length,
      exact: true,
      group: 'Players',
    },
    {
      label: 'Connect accounts',
      icon: 'user',
      href: '/admin/connect',
      count: 0,
      exact: false,
      group: 'People',
    },
    {
      label: 'Users and access',
      icon: 'key',
      href: '/admin/users',
      count: 0,
      exact: false,
      group: 'People',
    },
    {
      label: 'Comments',
      icon: 'comment',
      href: '/admin/comments',
      count: this.comments.queue().length,
      exact: false,
      group: 'Content',
    },
    {
      label: 'Tags',
      icon: 'tag',
      href: '/admin/tags',
      count: 0,
      exact: false,
      group: 'Content',
    },
    {
      label: 'Photo and video',
      icon: 'camera',
      href: '/admin/media',
      count: 0,
      exact: false,
      group: 'Content',
    },
    {
      label: 'Releases',
      icon: 'book',
      href: '/admin/releases',
      count: 1,
      exact: false,
      group: 'Content',
    },
    // A section of its own, not one of the people (S10.105)
    {
      label: 'Roles and permissions',
      icon: 'admin',
      href: '/admin/permissions',
      count: 0,
      exact: true,
      group: 'Settings',
    },
    {
      label: 'Feature flags',
      icon: 'flag',
      href: '/admin/features',
      count: 0,
      exact: true,
      group: 'Settings',
    },
    {
      label: 'Server',
      icon: 'server',
      href: '/admin/server',
      count: 0,
      exact: true,
      group: 'Settings',
    },
    {
      label: 'Visits',
      icon: 'eye',
      href: '/admin/visits',
      count: 0,
      exact: true,
      group: 'Settings',
    },
    {
      label: 'Backups',
      icon: 'download',
      href: '/admin/backups',
      count: 0,
      exact: true,
      group: 'Settings',
    },
  ]);
}
