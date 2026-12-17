import {
  Component,
  inject,
  ChangeDetectionStrategy,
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
  RELEASE_NOTES,
  ReleaseSeenService,
  releaseLine,
} from '@shared/lib/release-notes';
import { AuthService } from '@shared/auth/auth.service';
import {
  RATING_SYSTEMS,
  RatingSystemStore,
} from '@shared/store/rating-system.store';
import { type FeatureKey } from '@shared/config/feature-flags';
import { FeatureService, KIT } from '@shared/ui/kit';

interface NavLink {
  readonly name: string;
  readonly href: string;
  /** A symbol of the UI kit: bold and in the accent, a main page. */
  readonly icon: string;
  readonly badge?: boolean;
  /** `FF_PAGE_*` of the page: the item is in the menu only while the flag is on */
  readonly flag?: FeatureKey;
}

type FooterLink = readonly [name: string, href: string, flag: FeatureKey];

@Component({
  selector: 'sfl-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [HttpService, CookieService, JwtService],
})
export class AppComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  readonly userSignal = this.authService.user;
  /** The admin is open to a moderator and higher (`staffGuard`), so is its link. */
  readonly isStaff = this.authService.isModerator;
  readonly menuOpen = signal(false);
  protected readonly rating = inject(RatingSystemStore);
  protected readonly ratingSystems = RATING_SYSTEMS;
  protected readonly socials = ['Instagram', 'Telegram', 'YouTube', 'Facebook'];
  /** The admin area has its own sidebar shell (board Dashboard): no public header and footer. */
  protected readonly adminArea = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => e.urlAfterRedirects.startsWith('/admin')),
    ),
    { initialValue: this.router.url.startsWith('/admin') },
  );

  protected readonly releaseSeen = inject(ReleaseSeenService);
  protected readonly version = BUILD_INFO.version;
  protected readonly releaseLine = releaseLine(
    BUILD_INFO.version,
    RELEASE_NOTES.releases,
  );
  protected readonly year = new Date().getFullYear();

  private readonly features = inject(FeatureService);
  protected readonly isOn = (key: FeatureKey) => this.features.isOn(key);

  private readonly allLinks: readonly NavLink[] = [
    { name: 'Home', href: '/home', icon: 'home' },
    { name: 'Games', href: '/games', icon: 'ball', flag: 'FF_PAGE_GAMES' },
    {
      name: 'Players',
      href: '/players',
      icon: 'players',
      flag: 'FF_PAGE_PLAYERS',
    },
    {
      name: 'Captains',
      href: '/captains',
      icon: 'captain',
      flag: 'FF_PAGE_CAPTAINS',
    },
    {
      name: 'Compare',
      href: '/compare',
      icon: 'compare',
      flag: 'FF_PAGE_COMPARE',
    },
    {
      name: 'Release notes',
      href: '/releases',
      icon: 'book',
      flag: 'FF_PAGE_RELEASES',
      badge: true,
    },
    {
      name: 'Seasons',
      href: '/seasons',
      icon: 'trophy',
      flag: 'FF_PAGE_SEASONS',
    },
    {
      name: 'Calendar',
      href: '/calendar',
      icon: 'calendar',
      flag: 'FF_PAGE_CALENDAR',
    },
    { name: 'Rules', href: '/rules', icon: 'rules', flag: 'FF_PAGE_RULES' },
    { name: 'Vote', href: '/vote', icon: 'vote', flag: 'FF_PAGE_VOTE' },
    {
      name: 'Photo and video',
      href: '/media',
      icon: 'camera',
      flag: 'FF_PAGE_MEDIA',
    },
  ];
  protected readonly links = this.allLinks.filter(
    l => !l.flag || this.features.isOn(l.flag),
  );

  private readonly allFooterLeague: readonly FooterLink[] = [
    ['Games', '/games', 'FF_PAGE_GAMES'],
    ['Players', '/players', 'FF_PAGE_PLAYERS'],
    ['Captains', '/captains', 'FF_PAGE_CAPTAINS'],
    ['Seasons', '/seasons', 'FF_PAGE_SEASONS'],
    ['History', '/history', 'FF_PAGE_HISTORY'],
    ['Photo and video', '/media', 'FF_PAGE_MEDIA'],
  ];
  private readonly allFooterRules: readonly FooterLink[] = [
    ['Codex', '/rules', 'FF_PAGE_RULES'],
    ['Vote', '/vote', 'FF_PAGE_VOTE'],
    ['How points work', '/scoring', 'FF_PAGE_SCORING'],
    ['Suggest or complain anonymously', '/suggest', 'FF_PAGE_SUGGEST'],
    ['Privacy', '/privacy', 'FF_PAGE_PRIVACY'],
  ];
  /** The footer repeats the state of the flags: a link of a switched off page is not there */
  protected readonly footerLeague = this.allFooterLeague.filter(l =>
    this.features.isOn(l[2]),
  );
  protected readonly footerRules = this.allFooterRules.filter(l =>
    this.features.isOn(l[2]),
  );

  onSignOut() {
    this.authService.signOut().subscribe(response => {
      if (response) {
        this.router.navigate(['/']);
      }
    });
  }
}
