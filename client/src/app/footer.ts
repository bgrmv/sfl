import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitchComponent } from '@features/theme-switch';
import { BUILD_INFO } from '@shared/config/build-info';
import { LEAGUE_CONTACTS } from '@shared/config/league-contacts';
import { RULES_TABS } from '@shared/config/rules-section';
import { LATEST, releaseLine } from '@shared/lib/latest-release';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import {
  FeatureDirective,
  FeatureService,
  PageLinkPipe,
  isPageOn,
} from '@shared/ui/kit/feature';
import { IconComponent } from '@shared/ui/kit/icon';
import { ButtonDirective } from '@shared/ui/kit/primitives';

interface FooterLink {
  readonly label: string;
  readonly href: string;
}

const LEAGUE: readonly FooterLink[] = [
  { label: 'Games', href: '/games' },
  { label: 'Players', href: '/players' },
  { label: 'Statistics', href: '/stats' },
  { label: 'Captains', href: '/captains' },
  { label: 'Seasons', href: '/seasons' },
  { label: 'Calendar', href: '/calendar' },
  { label: 'History', href: '/history' },
  { label: 'Tags', href: '/tags' },
  { label: 'Photo and video', href: '/media' },
];

const RULES: readonly FooterLink[] = [
  ...RULES_TABS,
  { label: 'Vote', href: '/vote' },
  {
    label: 'Suggest or complain anonymously',
    href: '/suggest',
  },
  { label: 'Privacy', href: '/privacy' },
];

/**
 * The footer of the public pages (S10.174): the original site of the league, the menu,
 * the contacts and the socials. A column without content is not rendered.
 */
@Component({
  selector: 'sfl-footer',
  imports: [
    RouterLink,
    ButtonDirective,
    FeatureDirective,
    IconComponent,
    PageLinkPipe,
    ThemeSwitchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    footer {
      margin-top: 40px;
      border-top: 1px solid var(--sfl-border);
      background: var(--sfl-surface);
      padding: 24px 20px 16px;
    }
    .inner {
      max-width: var(--sfl-page);
      margin: 0 auto;
    }
    .origin {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 16px 24px;
      padding: 20px;
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
    }
    .origin__text {
      flex: 1 1 320px;
    }
    .origin p {
      margin: 6px 0 0;
      max-width: 32.5em;
    }
    h2 {
      margin: 0 0 4px;
      font: 700 var(--sfl-fs-h3) var(--sfl-font-body);
      text-transform: none;
    }
    .origin h2 {
      font: 600 var(--sfl-fs-h2-compact) var(--sfl-font-head);
    }
    .grid {
      display: grid;
      gap: 24px;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      margin-top: 28px;
    }
    .logo {
      font: 700 32px var(--sfl-font-head);
      color: var(--sfl-accent);
    }
    .about p {
      margin: 6px 0 0;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      font-size: var(--sfl-fs-sm);
    }
    li a {
      display: inline-flex;
      align-items: center;
      min-height: 32px;
    }
    li > span {
      display: block;
      padding: 6px 0;
    }
    .bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 24px;
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid var(--sfl-border);
    }
    @media (max-width: 480px) {
      .grid {
        grid-template-columns: 1fr 1fr;
      }
      .about {
        grid-column: 1 / -1;
      }
      .origin a {
        width: 100%;
      }
    }
  `,
  template: `
    <footer>
      <div class="inner">
        <section
          class="origin"
          aria-labelledby="footer-origin"
        >
          <div class="origin__text">
            <h2 id="footer-origin">We honour our traditions</h2>
            <p class="k-muted">
              Read the original articles and game reviews, published since 2010,
              on the first site of the league.
            </p>
          </div>
          <a
            sflBtn
            href="https://sport.kornatovsky.lv/"
            target="_blank"
            rel="noopener"
          >
            sport.kornatovsky.lv
            <sfl-icon
              name="arrowRight"
              [size]="16"
            />
            <span class="k-visually-hidden">(opens in a new tab)</span>
          </a>
        </section>

        <div class="grid">
          <div class="about">
            <div class="logo">SFL</div>
            <strong>Amateur football league</strong>
            <p class="k-muted k-small">
              A game every Saturday, in any weather. Results, ratings and the
              history of the league.
            </p>
          </div>
          @for (group of menu(); track group.title) {
            <nav [attr.aria-label]="'Footer: ' + group.title">
              <h2>{{ group.title }}</h2>
              <ul>
                @for (l of group.links; track l.href) {
                  <li>
                    <a [routerLink]="l.href | sflPage">{{ l.label }}</a>
                  </li>
                }
              </ul>
            </nav>
          }
          @if (lines.length) {
            <div>
              <h2>Contacts</h2>
              <ul>
                @for (line of lines; track line.text) {
                  <li>
                    @if (line.href) {
                      <a [href]="line.href">{{ line.text }}</a>
                    } @else {
                      <span>{{ line.text }}</span>
                    }
                  </li>
                }
              </ul>
            </div>
          }
          @if (contacts.socials.length) {
            <div>
              <h2>Follow us</h2>
              <ul>
                @for (s of contacts.socials; track s.name) {
                  <li>
                    @if (s.href) {
                      <a
                        [href]="s.href"
                        target="_blank"
                        rel="noopener"
                      >
                        {{ s.name }}
                        <span class="k-visually-hidden">
                          (opens in a new tab)
                        </span>
                      </a>
                    } @else {
                      <span>{{ s.name }}</span>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>

        <div class="bottom k-small k-muted">
          <span>© {{ year }} SFL</span>
          <a
            *sflFeature="'FF_SHELL_RELEASE_LINK'"
            [routerLink]="'/releases' | sflPage"
          >
            {{ releaseLine }} · What’s new
          </a>
          <sfl-theme-switch *sflFeature="'FF_SHELL_THEME_SWITCH'" />
        </div>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  private readonly features = inject(FeatureService);
  protected readonly contacts = inject(LEAGUE_CONTACTS);
  protected readonly lines = [
    ...(this.contacts.email ? [this.contacts.email] : []),
    ...this.contacts.lines,
  ];
  protected readonly releaseLine = releaseLine(BUILD_INFO.version, LATEST);
  protected readonly year = new Date().getFullYear();

  /** The footer repeats the state of the flags: a link of a switched off page is not there */
  protected readonly menu = computed(() =>
    [
      { title: 'League', links: LEAGUE },
      { title: 'Rules', links: RULES },
    ]
      .map(g => ({
        ...g,
        links: g.links.filter(l => isPageOn(this.features, l.href)),
      }))
      .filter(g => g.links.length),
  );
}
