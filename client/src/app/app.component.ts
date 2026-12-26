import {
  ApplicationRef,
  Component,
  inject,
  ChangeDetectionStrategy,
  computed,
  DestroyRef,
  ElementRef,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  concat,
  defer,
  distinctUntilChanged,
  filter,
  from,
  map,
  of,
  switchMap,
} from 'rxjs';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { HttpService } from '@shared/api/http.service';
import { JwtService } from '@shared/auth/jwt.service';
import { ReleaseSeenService } from '@shared/lib/latest-release';
import { NotificationBellComponent } from '@entities/notification';
import {
  FloatingNoteComponent,
  GameNoteBarComponent,
  GameNoteStore,
} from '@features/game-note';
import {
  ThemeMenuComponent,
  ThemeSwitchComponent,
} from '@features/theme-switch';
import { AuthService } from '@shared/auth/auth.service';
import { preloadNotifier } from '@shared/store/inject-notifier';
import { ThemeStore } from '@shared/store/theme.store';
import { type FeatureKey } from '@shared/config/feature-flags';
// Straight from the files, not the index of the kit: the index would bring every component
// of the kit into the first bundle (its budget is 900 kB, S12.3)
import {
  FeatureDirective,
  FeatureService,
  isPageOn,
  PageDirective,
  PageLinkPipe,
} from '@shared/ui/kit/feature';
import { HeightVarDirective } from '@shared/ui/kit/layout';
import { IconComponent } from '@shared/ui/kit/icon';
import { ButtonDirective } from '@shared/ui/kit/primitives';
import { RULES_TABS } from '@shared/config/rules-section';
import { BetaWelcomeComponent } from './beta-welcome';
import { BetaWelcomeService } from './beta-welcome.service';
import { FooterComponent } from './footer';
import { PageFocusService } from './page-focus';
import { SiteMenuComponent } from './site-menu';
import { UserMenuComponent } from './user-menu';

interface NavLink {
  readonly name: string;
  readonly href: string;
  /** A symbol of the UI kit: bold and in the accent, a main page. */
  readonly icon: string;
  readonly badge?: boolean;
  /** What the person finds there: the welcome window says it (S10.173). */
  readonly about: string;
  /** The other pages of the section: the item stays active on them too */
  readonly section?: readonly string[];
}

@Component({
  selector: 'sfl-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  imports: [
    PageLinkPipe,
    PageDirective,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    UserMenuComponent,
    SiteMenuComponent,
    FooterComponent,
    NotificationBellComponent,
    ButtonDirective,
    FeatureDirective,
    IconComponent,
    HeightVarDirective,
    FloatingNoteComponent,
    GameNoteBarComponent,
    ThemeMenuComponent,
    ThemeSwitchComponent,
    BetaWelcomeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown.escape)': 'closeMenu()' },
  providers: [HttpService, JwtService],
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly app = inject(ApplicationRef);
  private readonly authService = inject(AuthService);
  readonly userSignal = this.authService.user;
  /** The admin is open to a moderator and higher (`staffGuard`), so is its link. */
  readonly isStaff = this.authService.isModerator;
  /** The note of the game being processed floats over every page, the public ones too (S10.40). */
  protected readonly note = inject(GameNoteStore);
  readonly menuOpen = signal(false);
  private readonly burger = viewChild<ElementRef<HTMLButtonElement>>('burger');
  private readonly pageFocus = inject(PageFocusService);
  /** The admin area has its own sidebar shell (board Dashboard): no public header and footer. */
  protected readonly adminArea = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects.startsWith('/admin')),
    ),
    { initialValue: this.router.url.startsWith('/admin') },
  );
  /** Puts the chosen theme on the page, the admin included (S10.50) */
  protected readonly theme = inject(ThemeStore);
  protected readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /**
   * The page has its data. Until then the footer keeps its place but is not seen: the data
   * push it down the screen, and it jumped before the eyes (S12.3). A new address only, not
   * a new tab or filter of the same page.
   */
  protected readonly settled = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects.split(/[?#]/)[0]),
      distinctUntilChanged(),
      switchMap(() =>
        concat(
          of(false),
          defer(() => from(this.app.whenStable())).pipe(map(() => true)),
        ),
      ),
    ),
    { initialValue: false },
  );
  protected readonly inSection = (l: NavLink) =>
    !!l.section?.some(p => this.url().split(/[?#]/)[0] === p);

  protected readonly releaseSeen = inject(ReleaseSeenService);

  private readonly features = inject(FeatureService);
  protected readonly isOn = (key: FeatureKey) => this.features.isOn(key);

  /** The menu follows the flags of the person: a sign-in may open a page (S8.29) */
  private readonly allLinks = computed((): readonly NavLink[] => [
    {
      name: 'Home',
      href: '/home',
      icon: 'home',
      about: 'The start of the site',
    },
    {
      name: 'Games',
      href: '/games',
      icon: 'ball',
      about: 'Scores, squads and goals of the matches',
    },
    {
      name: 'Players',
      href: '/players',
      icon: 'players',
      about: 'Everyone who plays in the league',
    },
    {
      name: 'Statistics',
      href: '/stats',
      icon: 'podium',
      about: 'The table of the players: points, goals, medals',
    },
    {
      name: 'Captains',
      href: '/captains',
      icon: 'captain',
      about: 'How the teams of each captain play',
    },
    {
      name: 'Compare',
      href: '/compare',
      icon: 'compare',
      about: 'Two players side by side',
    },
    {
      name: 'Release notes',
      href: '/releases',
      icon: 'book',
      about: 'What is new on the site and what comes next',
      badge: true,
    },
    {
      name: 'Seasons',
      href: '/seasons',
      icon: 'trophy',
      about: 'The winners and awards of every season',
    },
    {
      name: 'Calendar',
      href: '/calendar',
      icon: 'calendar',
      about: 'The Saturdays of the season',
    },
    ...this.rulesLink(),
    {
      name: 'Vote',
      href: '/vote',
      icon: 'vote',
      about: 'Votes on the rules of the league',
    },
    {
      name: 'Tags',
      href: '/tags',
      icon: 'tag',
      about: 'Matches and photos by topic',
    },
    {
      name: 'Photo and video',
      href: '/media',
      icon: 'camera',
      about: 'The album of the league',
    },
  ]);
  /** One item for the section «Rules»: its first page that is on, the tabs lead to the rest */
  private rulesLink(): NavLink[] {
    const tabs = RULES_TABS.filter(t => isPageOn(this.features, t.href));
    if (!tabs.length) return [];
    return [
      {
        name: 'Rules',
        href: tabs[0].href,
        icon: 'rules',
        about: 'How we play and how points are counted',
        section: tabs.map(t => t.href),
      },
    ];
  }

  protected readonly links = computed(() =>
    this.allLinks().filter(l => isPageOn(this.features, l.href)),
  );

  constructor() {
    void this.app.whenStable().then(preloadNotifier);
    this.pageFocus.watch(inject(DestroyRef));
  }

  /** Not by the browser: with `<base href="/">` the link `#main` is the home page (S11.11) */
  protected skip(event: Event): void {
    event.preventDefault();
    this.pageFocus.toContent();
  }

  protected closeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.burger()?.nativeElement.focus();
  }

  /** The open menu of a phone covers the page: it does not stay behind the focus (S11.11) */
  protected leftMenu(event: FocusEvent): void {
    const to = event.relatedTarget as Node | null;
    const menu = event.currentTarget as HTMLElement;
    if (!to || menu.contains(to) || this.burger()?.nativeElement === to) return;
    this.menuOpen.set(false);
  }

  private readonly betaWelcome = inject(BetaWelcomeService);
  protected readonly welcomeDue = computed(() =>
    this.betaWelcome.isDueOn(this.url()),
  );
  protected readonly welcomeSeen = () => this.betaWelcome.markSeen();
  /** «Available now» is the menu itself, so it cannot fall behind the flags (S10.173) */
  protected readonly welcomeLinks = computed(() =>
    this.links().filter(l => l.href !== '/home'),
  );
}
