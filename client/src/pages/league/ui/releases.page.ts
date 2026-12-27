import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { BUILD_INFO } from '@shared/config/build-info';
import { ReleaseSeenService } from '@shared/lib/latest-release';
import {
  filterByArea,
  RELEASE_AREAS,
  storyUrl,
  type ReleaseArea,
  type ReleaseKind,
} from '@shared/lib/release-notes';
import { FeatureService, KIT } from '@shared/ui/kit';
import { dayText, monthText } from '@shared/lib/dates';
import { RELEASES_SOURCE } from '../model/releases-source';
import { ReleasesDigestComponent } from './releases-digest';

const PAGE_SIZE = 10;
const PLANS_SHOWN = 5;

const KIND_TONES = {
  New: 'accent',
  Improved: 'default',
  Fixed: 'muted',
  'Under the hood': 'muted',
} as const satisfies Record<ReleaseKind, string>;

/** Releases, the early history and the plan are built from docs/releases (S10.51, ADR 0022). */
@Component({
  selector: 'sfl-releases-page',
  imports: [...KIT, NgTemplateOutlet, ReleasesDigestComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .board {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: minmax(0, 1fr) 320px;
      align-items: start;
    }
    @media (max-width: 860px) {
      .board {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .stack {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: var(--sfl-gap);
      min-width: 0;
    }
    .older {
      align-self: flex-start;
    }
    .k-list > li {
      align-items: flex-start;
    }
    /* A long text starts beside its badge and wraps inside its own column */
    .text {
      flex: 1 1 200px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .area {
      white-space: nowrap;
    }
    .stories {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
    }
    @media (max-width: 600px) {
      .text,
      .stories {
        flex-basis: 100%;
      }
    }
    .lead {
      flex-basis: 100%;
      margin: 0;
    }
    .current .version {
      font-size: var(--sfl-fs-h1);
      color: var(--sfl-accent);
    }
    .version {
      margin: 0;
    }
    .build {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 6px 12px;
      margin: 0;
    }
    .build dd {
      margin: 0;
      font-weight: 700;
      text-align: right;
    }
  `,
  template: `
    @if (features.isOn('FF_PUBLIC_RELEASES_FOR_PEOPLE')) {
      <sfl-releases-digest />
    } @else {
      <div class="k-page">
        <sfl-page-head
          title="Release notes"
          lead="What we finished and when. Newest first."
        >
          <a
            sflBtn
            variant="ghost"
            href="/assets/releases.xml"
          >
            RSS feed
          </a>
        </sfl-page-head>

        <div
          class="k-row"
          role="group"
          aria-label="Filter by area"
        >
          <button
            sflBtn
            type="button"
            [variant]="area() === null ? 'primary' : 'ghost'"
            [attr.aria-pressed]="area() === null"
            (click)="pick(null)"
          >
            All
          </button>
          @for (a of areas; track a) {
            <button
              sflBtn
              type="button"
              [variant]="area() === a ? 'primary' : 'ghost'"
              [attr.aria-pressed]="area() === a"
              (click)="pick(a)"
            >
              {{ a }}
            </button>
          }
        </div>

        <div class="board">
          <div class="stack">
            @for (r of shown(); track r.version) {
              @let current = r.version === currentVersion;
              <sfl-card
                [class.current]="current"
                [attr.data-current]="current ? '' : null"
                [tone]="current ? 'score' : 'default'"
              >
                <div class="k-row">
                  @if (current) {
                    <sfl-badge tone="accent">Current release</sfl-badge>
                  }
                  <h2 class="k-head version">{{ r.version }}</h2>
                  <span class="k-muted k-small">{{ date(r.date) }}</span>
                </div>
                <b>{{ r.title }}</b>
                <ng-container
                  *ngTemplateOutlet="changes; context: { $implicit: r.changes }"
                />
              </sfl-card>
            }

            @if (hasOlder()) {
              <button
                class="older"
                sflBtn
                type="button"
                variant="ghost"
                (click)="limit.set(limit() + pageSize)"
              >
                Older releases
              </button>
            } @else if (early().length > 0) {
              <sfl-card title="Early history">
                <p class="k-small k-muted">
                  What was done before the first release.
                </p>
                @for (s of early(); track s.date) {
                  <h3 class="k-head">{{ s.title }}</h3>
                  <span class="k-muted k-small">{{ stageDate(s.date) }}</span>
                  @if (s.lead) {
                    <p>{{ s.lead }}</p>
                  }
                  <ng-container
                    *ngTemplateOutlet="
                      changes;
                      context: { $implicit: s.changes }
                    "
                  />
                }
              </sfl-card>
            } @else if (shown().length === 0) {
              <p class="k-muted">No changes in this area yet.</p>
            }
          </div>

          <div class="stack">
            @if (next.length > 0) {
              <sfl-card
                *sflFeature="'FF_PUBLIC_RELEASES_NEXT'"
                title="What is next"
              >
                <ul class="k-list">
                  @for (n of next; track n.title) {
                    <li>
                      <div class="k-row k-between k-grow">
                        <b>{{ n.title }}</b>
                        <sfl-badge
                          [tone]="
                            n.status === 'in progress' ? 'outline' : 'default'
                          "
                        >
                          {{ n.status }}
                        </sfl-badge>
                      </div>
                      <p class="lead k-muted k-small">{{ n.lead }}</p>
                    </li>
                  }
                </ul>
                <p class="k-small k-muted">
                  Order follows the priorities of the league: statistics first.
                </p>
              </sfl-card>
            }

            <sfl-card title="This build">
              <dl class="build k-small">
                <dt class="k-muted">Release</dt>
                <dd>{{ build.version }}</dd>
                <dt class="k-muted">Built</dt>
                <dd>{{ builtAt }}</dd>
                <!-- The image is built without .git: there the commit is not known -->
                @if (build.commit !== 'unknown') {
                  <dt class="k-muted">Commit</dt>
                  <dd>{{ build.commit }}</dd>
                }
              </dl>
            </sfl-card>
          </div>
        </div>
      </div>
    }

    <ng-template
      #changes
      let-list
    >
      <ul class="k-list">
        @for (c of list; track $index) {
          <li>
            <sfl-badge [tone]="tones[c.kind]">{{ c.kind }}</sfl-badge>
            <span class="text">
              {{ c.text }}
              @if (c.area) {
                <span class="area k-muted k-small">· {{ c.area }}</span>
              }
            </span>
            @if (c.stories.length > 0) {
              <span class="stories">
                @for (s of c.stories; track s.id) {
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
            }
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class ReleasesPageComponent {
  private readonly notes = inject(RELEASES_SOURCE);
  protected readonly features = inject(FeatureService);

  protected readonly areas = RELEASE_AREAS;
  protected readonly tones: Record<string, (typeof KIND_TONES)[ReleaseKind]> =
    KIND_TONES;
  protected readonly url = storyUrl;
  protected readonly date = dayText;
  protected readonly stageDate = monthText;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly currentVersion = this.notes.releases[0]?.version;
  protected readonly next = this.notes.next.slice(0, PLANS_SHOWN);
  protected readonly build = BUILD_INFO;
  protected readonly builtAt = dayText(BUILD_INFO.builtAt);

  protected readonly area = signal<ReleaseArea | null>(null);
  protected readonly limit = signal(PAGE_SIZE);
  private readonly releases = computed(() =>
    filterByArea(this.notes.releases, this.area()),
  );
  protected readonly shown = computed(() =>
    this.releases().slice(0, this.limit()),
  );
  protected readonly hasOlder = computed(
    () => this.releases().length > this.limit(),
  );
  protected readonly early = computed(() =>
    filterByArea(this.notes.early, this.area()),
  );

  constructor() {
    inject(ReleaseSeenService).markSeen();
  }

  protected pick(area: ReleaseArea | null): void {
    this.area.set(area);
    this.limit.set(PAGE_SIZE);
  }
}
