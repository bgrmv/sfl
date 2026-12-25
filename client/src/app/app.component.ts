import {
  Component,
  inject,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { CookieService } from '@shared/lib/cookie.service';
import { HttpService } from '@shared/api/http.service';
import { JwtService } from '@shared/auth/jwt.service';
import { BUILD_INFO } from '@shared/config/build-info';
import {
  LATEST,
  ReleaseSeenService,
  releaseLine,
} from '@shared/lib/latest-release';
import { NotificationBellComponent } from '@entities/notification';
import {
  FloatingNoteComponent,
  GameNoteBarComponent,
  GameNoteStore,
} from '@features/game-note';
import { AuthService } from '@shared/auth/auth.service';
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

type FooterLink = readonly [name: string, href: string];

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
    NotificationBellComponent,
    ButtonDirective,
    FeatureDirective,
    IconComponent,
    HeightVarDirective,
    FloatingNoteComponent,
    GameNoteBarComponent,
    BetaWelcomeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HttpService, CookieService, JwtService],
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  readonly userSignal = this.authService.user;
  /** The admin is open to a moderator and higher (`staffGuard`), so is its link. */
  readonly isStaff = this.authService.isModerator;
  /** The note of the game being processed floats over every page, the public ones too (S10.40). */
  protected readonly note = inject(GameNoteStore);
  readonly menuOpen = signal(false);
  protected readonly socials = ['Instagram', 'Telegram', 'YouTube', 'Facebook'];
  /** The admin area has its own sidebar shell (board Dashboard): no public header and footer. */
  protected readonly adminArea = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects.startsWith('/admin')),
    ),
    { initialValue: this.router.url.startsWith('/admin') },
  );
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly inSection = (l: NavLink) =>
    !!l.section?.some(p => this.url().split(/[?#]/)[0] === p);

  protected readonly releaseSeen = inject(ReleaseSeenService);
  protected readonly version = BUILD_INFO.version;
  protected readonly releaseLine = releaseLine(BUILD_INFO.version, LATEST);
  protected readonly year = new Date().getFullYear();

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

  private readonly betaWelcome = inject(BetaWelcomeService);
  protected readonly welcomeDue = computed(() =>
    this.betaWelcome.isDueOn(this.url()),
  );
  protected readonly welcomeSeen = () => this.betaWelcome.markSeen();
  /** «Available now» is the menu itself, so it cannot fall behind the flags (S10.173) */
  protected readonly welcomeLinks = computed(() =>
    this.links().filter(l => l.href !== '/home'),
  );

  private readonly allFooterLeague: readonly FooterLink[] = [
    ['Games', '/games'],
    ['Players', '/players'],
    ['Statistics', '/stats'],
    ['Captains', '/captains'],
    ['Seasons', '/seasons'],
    ['History', '/history'],
    ['Tags', '/tags'],
    ['Photo and video', '/media'],
  ];
  private readonly allFooterRules: readonly FooterLink[] = [
    ['Codex', '/rules'],
    ['Vote', '/vote'],
    ['How points work', '/scoring'],
    ['Suggest or complain anonymously', '/suggest'],
    ['Privacy', '/privacy'],
  ];
  /** The footer repeats the state of the flags: a link of a switched off page is not there */
  protected readonly footerLeague = computed(() =>
    this.allFooterLeague.filter(l => isPageOn(this.features, l[1])),
  );
  protected readonly footerRules = computed(() =>
    this.allFooterRules.filter(l => isPageOn(this.features, l[1])),
  );
}
