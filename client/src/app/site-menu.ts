import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitchComponent } from '@features/theme-switch';
import { BUILD_INFO } from '@shared/config/build-info';
import { RULES_TABS } from '@shared/config/rules-section';
import { ReleaseSeenService } from '@shared/lib/latest-release';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import {
  FeatureDirective,
  FeatureService,
  isPageOn,
  PageLinkPipe,
} from '@shared/ui/kit/feature';
import { IconComponent } from '@shared/ui/kit/icon';

interface MainPage {
  readonly name: string;
  readonly href: string;
  readonly icon: string;
  /** On a wide screen the logo leads home; five buttons is all a phone has room for */
  readonly only?: 'phone' | 'wide';
}

interface MorePage {
  readonly name: string;
  readonly href: string;
  readonly about: string;
  readonly phoneOnly?: boolean;
}

const MAIN: readonly MainPage[] = [
  { name: 'Home', href: '/home', icon: 'home', only: 'phone' },
  { name: 'Games', href: '/games', icon: 'ball' },
  { name: 'Players', href: '/players', icon: 'players', only: 'wide' },
  { name: 'Statistics', href: '/stats', icon: 'podium' },
  { name: 'Captains', href: '/captains', icon: 'captain' },
];

const ABOUT_RULES: Readonly<Record<string, string>> = {
  '/scoring': 'Both scoring systems',
  '/rules': 'The rules of the game',
  '/rules/symbols': 'Every icon and mark',
};

const MORE: readonly {
  readonly title: string;
  readonly pages: readonly MorePage[];
}[] = [
  {
    title: 'League',
    pages: [
      {
        name: 'Players',
        href: '/players',
        about: 'Everyone who plays',
        phoneOnly: true,
      },
      { name: 'Seasons', href: '/seasons', about: 'Winners and awards' },
      { name: 'Calendar', href: '/calendar', about: 'Saturdays and dates' },
      { name: 'History', href: '/history', about: 'How it all began' },
    ],
  },
  {
    title: 'Look closer',
    pages: [
      {
        name: 'Compare players',
        href: '/compare',
        about: 'Two people side by side',
      },
      {
        name: 'Photo and video',
        href: '/media',
        about: 'Albums of the games',
      },
      { name: 'Tags', href: '/tags', about: 'Games and photos by topic' },
    ],
  },
  {
    title: 'Rules',
    pages: [
      ...RULES_TABS.map(t => ({
        name: t.label,
        href: t.href,
        about: ABOUT_RULES[t.href] ?? '',
      })),
      { name: 'Vote', href: '/vote', about: 'New rules, decided together' },
    ],
  },
  {
    title: 'The site',
    pages: [
      {
        name: 'What is new',
        href: '/releases',
        about: `Release ${BUILD_INFO.version}`,
      },
      {
        name: 'Suggest or complain',
        href: '/suggest',
        about: 'Also without a name',
      },
      { name: 'Privacy', href: '/privacy', about: 'What the site keeps' },
    ],
  },
];

/**
 * The main menu (S10.191): the main pages in the header, the rest in groups under «More». On a
 * phone the same list is a bar at the bottom of the screen, under the thumb, and «More» fills
 * the space between the header and the bar. «More» is a disclosure (WAI-ARIA APG), as the
 * account menu: Escape, a click outside, the focus that leaves and a new page close it.
 */
@Component({
  selector: 'sfl-site-menu',
  imports: [
    RouterLink,
    FeatureDirective,
    IconComponent,
    PageLinkPipe,
    ThemeSwitchComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'outside($event)',
    '(keydown.escape)': 'escape()',
    '(focusout)': 'left($event)',
  },
  styles: `
    :host {
      flex: 1 1 auto;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 20px;
    }
    .item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: var(--sfl-target);
      padding: 2px 0 0;
      border: 0;
      border-bottom: 2px solid transparent;
      background: none;
      color: var(--sfl-muted);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
      white-space: nowrap;
      cursor: pointer;
    }
    .item:hover {
      color: var(--sfl-text);
      text-decoration: none;
    }
    .item sfl-icon {
      color: var(--sfl-accent);
    }
    .item.active,
    .item[aria-expanded='true'] {
      color: var(--sfl-text);
    }
    .item.active {
      border-bottom-color: var(--sfl-accent);
    }
    .new {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--sfl-accent);
    }
    .panel {
      position: absolute;
      top: 100%;
      left: 0;
      right: 0;
      max-height: calc(100dvh - var(--sfl-shell-top, 0px));
      overflow-y: auto;
      overscroll-behavior: contain;
      background: var(--sfl-surface);
      border-bottom: 1px solid var(--sfl-border);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
    }
    .groups {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 24px;
      max-width: var(--sfl-page);
      margin: 0 auto;
      padding: 20px;
    }
    h2 {
      margin: 0 0 4px;
      color: var(--sfl-muted);
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
    }
    .page {
      display: grid;
      padding: 8px 0;
      color: var(--sfl-text);
    }
    .page:hover .name {
      text-decoration: underline;
    }
    .page:hover {
      text-decoration: none;
    }
    .name {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 600;
    }
    .page[aria-current] .name {
      color: var(--sfl-accent);
    }
    .about {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    @media (min-width: 901px) {
      .phone-only {
        display: none;
      }
    }
    @media (max-width: 900px) {
      .wide-only {
        display: none;
      }
      .bar {
        position: fixed;
        inset: auto 0 0;
        flex-wrap: nowrap;
        gap: 0;
        height: var(--sfl-shell-bottom);
        padding-bottom: env(safe-area-inset-bottom, 0px);
        border-top: 1px solid var(--sfl-border);
        background: var(--sfl-surface);
      }
      .bar li {
        flex: 1 1 0;
        min-width: 0;
      }
      .item {
        position: relative;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        width: 100%;
        height: 100%;
        padding: 0;
        border-bottom: 0;
        border-top: 3px solid transparent;
        font-size: var(--sfl-fs-label);
      }
      .item:focus-visible {
        outline-offset: -3px;
      }
      .item sfl-icon {
        color: inherit;
      }
      .item.active,
      .item.active-phone,
      .item[aria-expanded='true'] {
        color: var(--sfl-accent);
      }
      .item.active,
      .item.active-phone {
        border-color: var(--sfl-accent);
      }
      .item .new {
        position: absolute;
        top: 6px;
        left: calc(50% + 12px);
      }
      .panel {
        position: fixed;
        top: var(--sfl-shell-top, 0px);
        bottom: var(--sfl-shell-bottom);
        max-height: none;
        border: 0;
        background: var(--sfl-bg);
        box-shadow: none;
      }
      .groups {
        grid-template-columns: 1fr;
        gap: 16px;
        padding: 16px;
      }
      .page {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        min-height: 48px;
        border-top: 1px solid var(--sfl-border);
      }
      .name {
        flex: none;
      }
      .about {
        text-align: right;
      }
    }
  `,
  template: `
    <nav aria-label="Main">
      <ul class="bar">
        @for (p of main(); track p.href) {
          <li
            [class.phone-only]="p.only === 'phone'"
            [class.wide-only]="p.only === 'wide'"
          >
            <a
              class="item"
              [routerLink]="p.href | sflPage"
              [class.active]="current() === p.href"
              [attr.aria-current]="ariaCurrent(p.href)"
              (click)="open.set(false)"
            >
              <sfl-icon
                [name]="p.icon"
                weight="bold"
              />
              {{ p.name }}
            </a>
          </li>
        }
        @if (more().length) {
          <li>
            <button
              #trigger
              type="button"
              class="item"
              aria-controls="site-menu-more"
              [attr.aria-expanded]="open()"
              [class.active]="inMore() === 'always'"
              [class.active-phone]="inMore() === 'phone'"
              (click)="open.set(!open())"
            >
              <sfl-icon
                [name]="open() ? 'close' : 'menu'"
                weight="bold"
              />
              More
              @if (release.unseen() && hasReleases()) {
                <span class="new"></span>
                <span class="k-visually-hidden">, new release</span>
              }
            </button>
          </li>
        }
      </ul>
      @if (open()) {
        <div
          id="site-menu-more"
          class="panel"
        >
          <div class="groups">
            @for (g of more(); track g.title) {
              <section
                [class.phone-only]="g.phoneOnly"
                [attr.aria-label]="g.title"
              >
                <h2>{{ g.title }}</h2>
                <ul>
                  @for (p of g.pages; track p.href) {
                    <li [class.phone-only]="p.phoneOnly">
                      <a
                        class="page"
                        [routerLink]="p.href | sflPage"
                        [attr.aria-current]="ariaCurrent(p.href)"
                        (click)="open.set(false)"
                      >
                        <span class="name">
                          {{ p.name }}
                          @if (p.href === '/releases' && release.unseen()) {
                            <span class="new"></span>
                            <span class="k-visually-hidden">(new release)</span>
                          }
                        </span>
                        <span class="about">{{ p.about }}</span>
                      </a>
                    </li>
                  }
                </ul>
              </section>
            }
            <sfl-theme-switch
              *sflFeature="'FF_SHELL_THEME_SWITCH'"
              class="phone-only"
            />
          </div>
        </div>
      }
    </nav>
  `,
})
export class SiteMenuComponent {
  /** The address of the open page. */
  readonly url = input.required<string>();

  private readonly features = inject(FeatureService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger =
    viewChild<ElementRef<HTMLButtonElement>>('trigger');
  protected readonly release = inject(ReleaseSeenService);

  protected readonly open = linkedSignal({
    source: this.url,
    computation: () => false,
  });

  /** The menu follows the flags of the person: a sign-in may open a page (S8.29) */
  protected readonly main = computed(() =>
    MAIN.filter(p => isPageOn(this.features, p.href)),
  );
  protected readonly more = computed(() =>
    MORE.map(g => {
      const pages = g.pages.filter(p => isPageOn(this.features, p.href));
      return { ...g, pages, phoneOnly: pages.every(p => p.phoneOnly) };
    }).filter(g => g.pages.length),
  );
  protected readonly hasReleases = computed(() =>
    isPageOn(this.features, '/releases'),
  );

  private readonly path = computed(() => this.url().split(/[?#]/)[0]);
  /** The page of the menu that is open or holds the open one; the longest address wins */
  protected readonly current = computed(() => {
    const path = this.path();
    return [...this.main(), ...this.more().flatMap(g => g.pages)]
      .map(p => p.href)
      .filter(href => path === href || path.startsWith(`${href}/`))
      .reduce((a, b) => (b.length > a.length ? b : a), '');
  });
  /** Is the current page behind «More»: always, on a phone only, or never */
  protected readonly inMore = computed(() => {
    const page = this.more()
      .flatMap(g => g.pages)
      .find(p => p.href === this.current());
    if (!page) return null;
    return page.phoneOnly ? 'phone' : 'always';
  });

  protected ariaCurrent(href: string): 'page' | 'true' | null {
    if (this.current() !== href) return null;
    return this.path() === href ? 'page' : 'true';
  }

  protected escape() {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger()?.nativeElement.focus();
  }

  protected left(event: FocusEvent) {
    const to = event.relatedTarget as Node | null;
    if (to && !this.host.nativeElement.contains(to)) this.open.set(false);
  }

  protected outside(event: Event) {
    if (!this.host.nativeElement.contains(event.target as Node))
      this.open.set(false);
  }
}
