import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { BUILD_INFO } from '@shared/config/build-info';
import { dayText, monthText } from '@shared/lib/dates';
import {
  digestByDay,
  digestOf,
  filterByArea,
  RELEASE_AREAS,
  storyUrl,
  type ChangeDigest,
  type ReleaseArea,
  type ReleaseDay,
} from '@shared/lib/release-notes';
import { KIT } from '@shared/ui/kit';
import { RELEASES_SOURCE } from '../model/releases-source';

const DAYS_SHOWN = 3;
/** Of the last day with news, and of every day before it. */
const RELEASES_SHOWN = { last: 5, before: 3 } as const;
const RELEASES_STEP = 10;
const PLANS_SHOWN = 5;

/** What a visitor notices, day by day; the rest and the numbers of the stories are folded (S10.195). */
@Component({
  selector: 'sfl-releases-digest',
  imports: [...KIT, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .board {
      display: grid;
      gap: var(--sfl-gap-lg);
      grid-template-columns: minmax(0, 1fr) 300px;
      align-items: start;
    }
    .stack,
    .day {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      min-width: 0;
    }
    .stack {
      gap: var(--sfl-gap-lg);
    }
    .more {
      align-self: flex-start;
    }
    .area {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .area select {
      width: auto;
    }
    .version {
      margin-right: 8px;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-h2);
      font-weight: 600;
      line-height: 1.1;
    }
    .first .version {
      color: var(--sfl-accent);
    }
    .title {
      line-height: 1.35;
    }
    .news > li {
      display: grid;
      grid-template-columns: 92px minmax(0, 1fr);
      align-items: start;
      gap: 6px 14px;
      border-top: 1px solid var(--sfl-border);
      border-bottom: 0;
    }
    .news sfl-badge {
      justify-content: center;
    }
    .text {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    summary {
      width: fit-content;
      padding: 9px 0;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      cursor: pointer;
    }
    summary:hover {
      color: var(--sfl-text);
    }
    .fold {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0 0 8px 18px;
      font-size: var(--sfl-fs-sm);
      overflow-wrap: anywhere;
    }
    .stories {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
    }
    .news + details {
      margin-top: -8px;
    }
    @media (max-width: 860px) {
      .board {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    @media (max-width: 600px) {
      .version {
        display: block;
        margin-bottom: 6px;
      }
      .news > li {
        grid-template-columns: minmax(0, 1fr);
      }
      .news sfl-badge {
        justify-self: start;
      }
    }
  `,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="What is new"
        lead="What changed for players and fans. The rest is folded."
      >
        <span class="area">
          <label
            class="k-label"
            for="release-area"
          >
            About
          </label>
          <select
            id="release-area"
            class="k-select"
            (change)="pick($event)"
          >
            <option value="">Everything</option>
            @for (a of areas; track a) {
              <option [value]="a">{{ a }}</option>
            }
          </select>
        </span>
        <a
          sflBtn
          variant="ghost"
          href="/assets/releases.xml"
        >
          RSS feed
        </a>
      </sfl-page-head>

      <div class="board">
        <div class="stack">
          @for (d of shownDays(); track d.date; let firstDay = $first) {
            <section
              class="day"
              [attr.aria-labelledby]="'day-' + d.date"
            >
              <h2
                tabindex="-1"
                [id]="'day-' + d.date"
              >
                {{ date(d.date) }}
              </h2>
              @for (r of newsOf(d); track r.version; let first = $first) {
                @let top = firstDay && first;
                <sfl-card
                  [attr.data-release]="r.version"
                  [class.first]="top"
                  [tone]="top ? 'score' : 'default'"
                >
                  <h3
                    class="title"
                    tabindex="-1"
                    [id]="'release-' + r.version"
                  >
                    <span class="version">{{ r.version }}</span>
                    {{ r.title }}
                  </h3>
                  <ng-container
                    *ngTemplateOutlet="digest; context: { $implicit: r }"
                  />
                </sfl-card>
              }
              @if (d.news.length > newsOf(d).length) {
                <button
                  class="more"
                  sflBtn
                  type="button"
                  variant="ghost"
                  (click)="showMore(d)"
                >
                  {{ d.news.length - newsOf(d).length }} more of
                  {{ date(d.date) }}
                </button>
              }
              @if (d.quiet.length > 0) {
                <details data-quiet>
                  <summary>
                    {{ count(d.quiet.length, 'release', 'releases') }} for
                    organisers and technical
                  </summary>
                  <div class="fold">
                    @for (r of d.quiet; track r.version) {
                      <details>
                        <summary>{{ r.version }} · {{ r.title }}</summary>
                        <ng-container
                          *ngTemplateOutlet="rest; context: { $implicit: r }"
                        />
                      </details>
                    }
                  </div>
                </details>
              }
            </section>
          } @empty {
            @if (early().length === 0) {
              <p class="k-muted">No changes in this area yet.</p>
            }
          }

          @if (days().length > daysLimit()) {
            <button
              class="more"
              sflBtn
              type="button"
              variant="ghost"
              (click)="showEarlier()"
            >
              Earlier days
            </button>
          } @else if (early().length > 0) {
            <section
              class="day"
              aria-labelledby="early"
            >
              <h2 id="early">Before the first release</h2>
              @for (s of early(); track s.date) {
                <sfl-card>
                  <h3>{{ s.title }}</h3>
                  <span class="k-muted k-small">{{ month(s.date) }}</span>
                  @if (s.lead) {
                    <p>{{ s.lead }}</p>
                  }
                  <ng-container
                    *ngTemplateOutlet="digest; context: { $implicit: s }"
                  />
                </sfl-card>
              }
            </section>
          }
        </div>

        <div class="day">
          @if (next.length > 0) {
            <sfl-card
              *sflFeature="'FF_PUBLIC_RELEASES_NEXT'"
              title="Coming next"
            >
              <ul class="k-list">
                @for (n of next; track n.title) {
                  <li>
                    <b>{{ n.title }}</b>
                    @if (n.status === 'in progress') {
                      <sfl-badge tone="outline">in progress</sfl-badge>
                    }
                    <span class="k-muted k-small">{{ n.lead }}</span>
                  </li>
                }
              </ul>
            </sfl-card>
          }
          <p
            class="k-muted k-small"
            data-build
          >
            On the site now: {{ build.version }}, built {{ builtAt }}
            <!-- The image is built without .git: there the commit is not known -->
            @if (build.commit !== 'unknown') {
              ({{ build.commit }})
            }
          </p>
        </div>
      </div>
    </div>

    <ng-template
      #digest
      let-item
    >
      @if (item.people.length > 0) {
        <ul class="k-list news">
          @for (c of item.people; track $index) {
            <li>
              <sfl-badge>{{ c.area ?? 'Site' }}</sfl-badge>
              <span class="text">{{ c.text }}</span>
            </li>
          }
        </ul>
      }
      @if (foldOf(item); as label) {
        <details>
          <summary>{{ label }}</summary>
          <ng-container
            *ngTemplateOutlet="rest; context: { $implicit: item }"
          />
        </details>
      }
    </ng-template>

    <ng-template
      #rest
      let-item
    >
      <ul class="fold">
        @for (c of item.organisers; track $index) {
          <li>{{ c.text }}</li>
        }
        @for (c of item.technical; track $index) {
          <li class="k-muted">Technical: {{ c.text }}</li>
        }
        @if (item.stories.length > 0) {
          <li>
            <span class="stories">
              Stories:
              @for (s of item.stories; track s.id) {
                <a
                  class="k-link"
                  target="_blank"
                  rel="noopener"
                  [href]="url(s)"
                >
                  {{ s.id }}
                </a>
              }
            </span>
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class ReleasesDigestComponent {
  private readonly notes = inject(RELEASES_SOURCE);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly areas = RELEASE_AREAS;
  protected readonly url = storyUrl;
  protected readonly date = dayText;
  protected readonly month = monthText;
  protected readonly next = this.notes.next.slice(0, PLANS_SHOWN);
  protected readonly build = BUILD_INFO;
  protected readonly builtAt = dayText(BUILD_INFO.builtAt);

  protected readonly area = signal<ReleaseArea | null>(null);
  protected readonly daysLimit = signal(DAYS_SHOWN);
  /** How many releases of a day are open, when more than the first ones. */
  private readonly opened = signal<Readonly<Record<string, number>>>({});

  protected readonly days = computed(() =>
    digestByDay(this.notes.releases, this.area()),
  );
  protected readonly shownDays = computed(() =>
    this.days().slice(0, this.daysLimit()),
  );
  protected readonly early = computed(() =>
    filterByArea(this.notes.early, this.area()).map(s =>
      digestOf(s, this.area()),
    ),
  );

  protected newsOf(day: ReleaseDay) {
    const first =
      day === this.days()[0] ? RELEASES_SHOWN.last : RELEASES_SHOWN.before;
    return day.news.slice(0, this.opened()[day.date] ?? first);
  }

  protected foldOf(item: ChangeDigest): string {
    const parts = [
      item.organisers.length && `${item.organisers.length} for organisers`,
      item.technical.length && `${item.technical.length} technical`,
    ].filter(Boolean);
    if (parts.length > 0) return `More: ${parts.join(', ')}`;
    return item.stories.length > 0 ? 'Stories' : '';
  }

  protected count(n: number, one: string, many: string): string {
    return `${n} ${n === 1 ? one : many}`;
  }

  protected pick(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.area.set(RELEASE_AREAS.find(a => a === value) ?? null);
    this.daysLimit.set(DAYS_SHOWN);
    this.opened.set({});
  }

  protected showMore(day: ReleaseDay): void {
    const shown = this.newsOf(day).length;
    this.opened.update(o => ({ ...o, [day.date]: shown + RELEASES_STEP }));
    this.focus(`release-${day.news[shown].version}`);
  }

  protected showEarlier(): void {
    const first = this.days()[this.daysLimit()];
    this.daysLimit.update(n => n + DAYS_SHOWN);
    this.focus(`day-${first.date}`);
  }

  /** The button may be gone after the last step: the reader goes on from the first new heading. */
  private focus(id: string): void {
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector<HTMLElement>(`[id="${id}"]`)
          ?.focus(),
      { injector: this.injector },
    );
  }
}
