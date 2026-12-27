import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { isInAudience, isLongActive } from '@sfl/domain';
import { FEATURE_AUDIENCES, FIXED_FEATURES } from '@sfl/schemas';
import type {
  FeatureAudience,
  FeatureAudienceInput,
  FeatureAudienceRow,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { FEATURE_KEYS } from '@shared/config/feature-catalog';
import { FEATURE_FLAGS, type FeatureKey } from '@shared/config/feature-flags';
import { PAGE_FLAGS } from '@shared/config/page-flags';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT } from '@shared/ui/kit';
import { FeatureAudiencesService } from '../api/feature-audiences.service';
import { FEATURE_PLACES, partnersOf } from '../model/feature-places';
import { featureText, searchFeatures } from '../model/feature-search';
import {
  areaOf,
  FEATURE_PAGES,
  FEATURE_SECTIONS,
  featureTitle,
  type FeatureArea,
  type FeaturePage,
  pageOf,
  readable,
} from '../model/feature-tree';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

const LABELS: Readonly<Record<FeatureAudience, string>> = {
  ADMIN: 'Admin only',
  EDITOR: 'Editor and higher',
  MODERATOR: 'Moderator and higher',
  USER: 'Everyone signed in',
  EVERYONE: 'Everyone',
};

/** The first word of the name of a flag, as a person reads it (S10.217). */
const AREAS: Readonly<Record<FeatureArea, string>> = {
  PUBLIC: 'Public',
  ADMIN: 'Admin',
};
const ALL_AREAS = 'All';

interface FlagRow extends FeatureAudienceRow {
  readonly area: FeatureArea;
  readonly key: FeatureKey;
  readonly kind: string;
  readonly dummy: boolean;
  readonly fixed: boolean;
}
type Choices = Readonly<
  Record<string, { label: string; has: (f: FlagRow) => boolean }>
>;

const seenBy = (who: string, roles: readonly string[]) => ({
  label: `Seen by ${who}`,
  has: (f: FlagRow) => f.enabled && isInAudience(roles, f.audience),
});
const kind = (label: string, name: string) => ({
  label,
  has: (f: FlagRow) => f.kind === name,
});

/** Each choice narrows the list, all together; the first one of each narrows nothing. */
const FILTERS = {
  area: {
    all: { label: ALL_AREAS, has: () => true },
    PUBLIC: { label: AREAS.PUBLIC, has: f => f.area === 'PUBLIC' },
    ADMIN: { label: AREAS.ADMIN, has: f => f.area === 'ADMIN' },
  },
  state: {
    all: { label: 'On and off', has: () => true },
    on: { label: 'On', has: f => f.enabled },
    off: { label: 'Off', has: f => !f.enabled },
    trial: {
      label: 'On trial: only the admin sees it',
      has: f => f.enabled && f.audience === 'ADMIN' && !f.fixed,
    },
  },
  seen: {
    all: { label: 'Seen by anyone', has: () => true },
    guest: seenBy('a guest', []),
    user: seenBy('a signed-in person', ['USER']),
    moderator: seenBy('a moderator', ['MODERATOR']),
    editor: seenBy('an editor', ['EDITOR']),
    admin: seenBy('the admin', ['ADMIN']),
  },
  kind: {
    all: { label: 'Pages and blocks', has: () => true },
    page: kind('Whole pages', 'page'),
    block: kind('Blocks of a page', 'block'),
    element: kind('Details of a block', 'element'),
    unused: kind('Not used yet', 'unused'),
    dummy: { label: 'Made up data', has: f => f.dummy },
  },
} as const satisfies Readonly<Record<string, Choices>>;
type FilterName = keyof typeof FILTERS;

const SORTS = {
  place: 'By place',
  changed: 'Last changed',
  name: 'By name',
} as const;
type Sort = keyof typeof SORTS;

const NO_FILTER: Readonly<Record<FilterName, string>> = {
  area: 'all',
  state: 'all',
  seen: 'all',
  kind: 'all',
};
/** So few flags are quicker to read as one list than to open one by one in the tree. */
const FEW = 12;
/** Said under the title of a flag; a block is the usual case and needs no word. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  page: 'whole page',
  element: 'detail',
  unused: 'not used by the site yet',
};
const KIND_ORDER = ['page', 'block', 'element', 'unused'];

const flagsOf = (page: FeaturePage): readonly FeatureKey[] =>
  page.path ? PAGE_FLAGS[page.path] : [];

/** The flags in the order of the tree. */
const PLACED = FEATURE_PAGES.flatMap(page =>
  FEATURE_KEYS.filter(key => pageOf(key) === page)
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(FEATURE_PLACES[a].kind) -
        KIND_ORDER.indexOf(FEATURE_PLACES[b].kind),
    )
    .map(key => ({ key, page })),
);

/**
 * Feature flags (S8.29, S10.171, ADR 0038): the switch of each feature, who sees it, since when,
 * what it is and where. A choice is saved at once in the database and works without a release.
 * A closed tree "section, page, what is on it", and one flat list for a search (S10.208).
 */
@Component({
  selector: 'sfl-admin-features-page',
  imports: [DateTextPipe, NgTemplateOutlet, RouterLink, ...KIT],
  providers: [FeatureAudiencesService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .flags {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    @media (max-width: 600px) {
      .flags {
        min-height: 100vh;
      }
    }
    /* Stays in sight under the header while the list is scrolled */
    .flag-search {
      position: sticky;
      top: var(--sfl-shell-top, 0px);
      z-index: 5;
      padding: 8px 0;
      background: var(--sfl-bg);
    }
    .flag-search .k-input {
      width: 100%;
    }
    .flag-filters {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(150px, 45%), 1fr));
      gap: 8px;
    }
    .flag-filters .k-select {
      width: 100%;
      min-width: 0;
    }
    .flag-area {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin: 8px 0 0;
      padding-right: 13px;
      font: 600 var(--sfl-fs-md) var(--sfl-font-body);
    }
    .flag-try {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .flag-tree {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .flag-section {
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .flag-tree h2,
    .flag-tree h3 {
      font-size: inherit;
    }
    .flag-open {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-height: 48px;
      padding: 8px 12px;
      border: 0;
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-md) var(--sfl-font-body);
      text-align: left;
      cursor: pointer;
    }
    h2 .flag-open {
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .flag-open::before {
      content: '';
      flex: none;
      width: 7px;
      height: 7px;
      margin: 0 4px;
      border-right: 2px solid var(--sfl-muted);
      border-bottom: 2px solid var(--sfl-muted);
      transform: rotate(-45deg);
    }
    .flag-open[aria-expanded='true']::before {
      transform: rotate(45deg);
    }
    .flag-open:focus-visible {
      outline-offset: -2px;
    }
    .flag-count {
      margin-left: auto;
      color: var(--sfl-muted);
      font: 500 var(--sfl-fs-sm) var(--sfl-font-body);
      letter-spacing: 0;
      text-align: right;
      text-transform: none;
      white-space: nowrap;
    }
    .flag-page {
      border-top: 1px solid var(--sfl-border);
    }
    .flag-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .flag-page .flag-list {
      padding-left: 16px;
    }
    .flag-list > li {
      border-top: 1px solid var(--sfl-border);
    }
    .flag-list--flat > li:first-child {
      border-top: 0;
    }
    .flag-line {
      display: flex;
      align-items: center;
    }
    .flag-line .flag-open {
      flex: 1;
      min-width: 0;
    }
    .flag-words {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .flag-words small {
      display: block;
      color: var(--sfl-muted);
      font: 400 var(--sfl-fs-sm) var(--sfl-font-body);
    }
    /* The whole end of the line is the switch: easy to hit with a thumb */
    .flag-switch {
      display: flex;
      flex: none;
      align-items: center;
      align-self: stretch;
      min-height: 48px;
      padding: 0 12px;
      cursor: pointer;
    }
    .flag-more {
      display: grid;
      gap: 8px;
      padding: 0 12px 12px 35px;
    }
    .flag-more code {
      overflow-wrap: anywhere;
    }
    .flag-more .k-select {
      max-width: 100%;
    }
    .flag-link[href] {
      color: var(--sfl-link);
      text-decoration: underline;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_FEATURES'"
    >
      <sfl-page-head
        title="Feature flags"
        lead="What is on and who sees it. A change works at once; a person gets it with the next opening of the site. To try a feature first, open its line and press “Try it: only the admin”."
      />
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (loading()) {
        <sfl-state kind="loading" />
      } @else if (loaded()) {
        <div class="flags">
          <div class="flag-search">
            <input
              class="k-input"
              type="search"
              autocomplete="off"
              aria-label="Search a feature flag"
              placeholder="For example: comments game"
              [value]="query()"
              (focus)="toTop($any($event.target))"
              (input)="query.set($any($event.target).value)"
            />
          </div>
          <sfl-segmented
            label="Public or Admin"
            [options]="areaLabels"
            [value]="areaLabel()"
            (changed)="pickArea($event)"
          />
          <div class="flag-filters">
            @for (f of filters; track f.name) {
              <select
                class="k-select"
                [attr.aria-label]="f.label"
                (change)="narrow(f.name, $any($event.target).value)"
              >
                @for (o of f.options; track o.id) {
                  <option
                    [value]="o.id"
                    [selected]="o.id === chosen()[f.name]"
                  >
                    {{ o.label }}
                  </option>
                }
              </select>
            }
            <select
              class="k-select"
              aria-label="Sort"
              (change)="sort.set($any($event.target).value)"
            >
              @for (o of sorts; track o.id) {
                <option
                  [value]="o.id"
                  [selected]="o.id === sort()"
                >
                  {{ o.label }}
                </option>
              }
            </select>
          </div>
          @if (longActive()) {
            <div>
              <button
                sflBtn
                size="sm"
                [variant]="onlyLong() ? 'primary' : 'secondary'"
                type="button"
                data-long
                [attr.aria-pressed]="onlyLong()"
                (click)="onlyLong.set(!onlyLong())"
              >
                Long active ({{ longActive() }})
              </button>
            </div>
          }
          @if (onlyLong()) {
            <p class="k-muted k-small">
              On for everyone for three months without a change: the flag can go
              and the feature stay for good. Ask for it to be removed from the
              code.
            </p>
          }
          <div
            class="k-row k-between"
            role="status"
          >
            <span>{{ summary() }}</span>
            @if (narrowed()) {
              <button
                sflBtn
                size="sm"
                variant="ghost"
                type="button"
                data-reset
                (click)="reset()"
              >
                Show all
              </button>
            }
          </div>

          @if (flat(); as rows) {
            @if (rows.length) {
              <ul class="flag-section flag-list flag-list--flat">
                @for (f of rows; track f.key) {
                  <li [attr.data-flag]="f.key">
                    <ng-container
                      [ngTemplateOutlet]="flag"
                      [ngTemplateOutletContext]="{ $implicit: f, page: true }"
                    />
                  </li>
                }
              </ul>
            }
          } @else {
            <div class="flag-tree">
              @for (s of tree(); track s.title) {
                @if (s.areaCount) {
                  <p
                    class="flag-area"
                    [attr.data-area]="s.area"
                  >
                    {{ areas[s.area] }}
                    <span class="flag-count">{{ s.areaCount }}</span>
                  </p>
                }
                <section class="flag-section">
                  <h2>
                    <button
                      class="flag-open"
                      type="button"
                      [attr.aria-expanded]="open().has(s.title)"
                      (click)="toggle(s.title)"
                    >
                      {{ s.title }}
                      <span class="flag-count">{{ s.count }}</span>
                    </button>
                  </h2>
                  @if (open().has(s.title)) {
                    @for (p of s.pages; track p.title) {
                      @if (s.pages.length === 1) {
                        <ng-container
                          [ngTemplateOutlet]="flagsOf"
                          [ngTemplateOutletContext]="{ $implicit: p.rows }"
                        />
                      } @else {
                        <div class="flag-page">
                          <h3>
                            <button
                              class="flag-open"
                              type="button"
                              [attr.aria-expanded]="
                                open().has(s.title + p.title)
                              "
                              (click)="toggle(s.title + p.title)"
                            >
                              {{ p.title }}
                              @if (p.closed) {
                                <sfl-badge tone="outline">
                                  page is off
                                </sfl-badge>
                              }
                              <span class="flag-count">{{ p.count }}</span>
                            </button>
                          </h3>
                          @if (open().has(s.title + p.title)) {
                            <ng-container
                              [ngTemplateOutlet]="flagsOf"
                              [ngTemplateOutletContext]="{ $implicit: p.rows }"
                            />
                          }
                        </div>
                      }
                    }
                  }
                </section>
              }
            </div>
          }
        </div>
      }
    </div>

    <ng-template
      #flagsOf
      let-rows
    >
      <ul class="flag-list">
        @for (f of rows; track f.key) {
          <li [attr.data-flag]="f.key">
            <ng-container
              [ngTemplateOutlet]="flag"
              [ngTemplateOutletContext]="{ $implicit: f }"
            />
          </li>
        }
      </ul>
    </ng-template>

    <ng-template
      #flag
      let-f
      let-page="page"
    >
      <div class="flag-line">
        <button
          class="flag-open"
          type="button"
          data-more
          [attr.aria-expanded]="open().has(f.key)"
          (click)="toggle(f.key)"
        >
          <span class="flag-words">
            {{ f.title }}
            <small>
              @if (page) {
                <span data-page>{{ areas[f.area] }} · {{ f.page.title }}</span>
              }
              @if (page && f.note) {
                ·
              }
              {{ f.note }}
              @if (sort() === 'changed' && f.changedAt) {
                · {{ f.changedAt | sflDate }}
              }
            </small>
            @if (f.dummy) {
              <sfl-badge tone="neg">made up data</sfl-badge>
            }
            @if (f.long) {
              <sfl-badge tone="accent">✓ long active</sfl-badge>
            }
          </span>
        </button>
        <label class="flag-switch">
          <input
            class="k-switch"
            type="checkbox"
            role="switch"
            [attr.aria-label]="f.page.title + ', ' + f.title"
            [checked]="f.enabled"
            [disabled]="f.fixed || saving().has(f.key)"
            (change)="turn(f.key, $any($event.target))"
          />
        </label>
      </div>
      @if (open().has(f.key)) {
        <div class="flag-more k-small">
          <div data-where>
            {{ f.where }}
            @if (f.link; as link) {
              ·
              <a
                class="flag-link"
                target="_blank"
                [routerLink]="link | sflPage"
              >
                {{ link }}
              </a>
            }
          </div>
          @if (f.partners.length) {
            <div>
              Works only together with {{ f.partners.join(', ') }}: both must be
              on.
            </div>
          }
          @if (f.fixed) {
            <div>Stays on: nobody locks the admin out.</div>
          }
          @if (!f.fixed && (!f.enabled || f.audience === 'ADMIN')) {
            <div class="flag-try">
              @if (!f.enabled) {
                <button
                  sflBtn
                  size="sm"
                  type="button"
                  data-try
                  [disabled]="saving().has(f.key)"
                  (click)="turnOnFor(f.key, 'ADMIN')"
                >
                  Try it: only the admin
                </button>
              }
              <button
                sflBtn
                size="sm"
                variant="secondary"
                type="button"
                data-everyone
                [disabled]="saving().has(f.key)"
                (click)="turnOnFor(f.key, 'EVERYONE')"
              >
                Turn on for everyone
              </button>
            </div>
          }
          <label>
            Seen by
            <select
              class="k-select"
              [attr.aria-label]="'Seen by, ' + f.page.title + ', ' + f.title"
              [disabled]="f.fixed || saving().has(f.key)"
              (change)="choose(f.key, $any($event.target))"
            >
              @for (a of audiences; track a) {
                <option
                  [value]="a"
                  [selected]="a === f.audience"
                >
                  {{ labels[a] }}
                </option>
              }
            </select>
          </label>
          @if (f.changedAt) {
            <div
              class="k-muted"
              data-since
            >
              {{ f.enabled ? 'On' : 'Off' }} since
              {{ f.changedAt | sflDate: 'time' }}
            </div>
          }
          <div class="k-muted">
            <code>{{ f.key }}</code>
            <br />
            {{ f.needs }}
          </div>
        </div>
      }
    </ng-template>
  `,
})
export class AdminFeaturesPageComponent {
  private readonly service = inject(FeatureAudiencesService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  /** What each flag is; whether it is on comes from the database. */
  private readonly build = inject(FEATURE_FLAGS);
  private readonly now = new Date();

  protected readonly audiences = FEATURE_AUDIENCES;
  protected readonly labels: Readonly<Record<string, string>> = LABELS;
  protected readonly areas: Readonly<Record<string, string>> = AREAS;
  protected readonly areaLabels = Object.values(FILTERS.area).map(a => a.label);
  protected readonly filters = (
    [
      ['state', 'On or off'],
      ['seen', 'Seen by'],
      ['kind', 'Kind'],
    ] as const
  ).map(([name, label]) => ({
    name,
    label,
    options: Object.entries(FILTERS[name] as Choices).map(([id, o]) => ({
      id,
      label: o.label,
    })),
  }));
  protected readonly sorts = Object.entries(SORTS).map(([id, label]) => ({
    id,
    label,
  }));
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly query = signal('');
  protected readonly chosen = signal(NO_FILTER);
  protected readonly areaLabel = computed(
    () => (FILTERS.area as Choices)[this.chosen().area].label,
  );
  protected readonly sort = signal<Sort>('place');
  /** What is opened: a section, a page, the details of a flag. All is closed at first. */
  protected readonly open = signal<ReadonlySet<string>>(new Set());
  protected readonly onlyLong = signal(false);
  protected readonly saving = signal<ReadonlySet<FeatureKey>>(new Set());
  private readonly stored = signal<ReadonlyMap<string, FeatureAudienceRow>>(
    new Map(),
  );

  /** Every flag in the order of the tree: page by page, the page itself first. */
  private readonly rows = computed(() => {
    const stored = this.stored();
    const isOn = (key: FeatureKey) => !!stored.get(key)?.enabled;
    return PLACED.flatMap(({ key, page }) => {
      const row = stored.get(key);
      if (!row) return [];
      const { needs, dummy } = this.build[key];
      const place = FEATURE_PLACES[key];
      const fixed = FIXED_FEATURES.includes(key);
      const closed = !flagsOf(page).every(isOn);
      const missing = flagsOf(page).filter(k => k !== key && !isOn(k));
      return {
        ...row,
        ...place,
        key,
        area: areaOf(key),
        page,
        closed,
        title: featureTitle(key),
        where: readable(place.where),
        needs,
        dummy,
        fixed,
        note: [
          KIND_WORDS[place.kind],
          row.audience !== 'EVERYONE' && LABELS[row.audience],
          missing.length > 0 &&
            (KIND_ORDER[0] === place.kind
              ? `also needs ${missing.map(k => `“${featureTitle(k)}”`).join(', ')}, it is off`
              : row.enabled && 'nobody sees it, the page is off'),
        ]
          .filter(Boolean)
          .join(' · '),
        // Made up data is not finished, and the page of the flags needs its own
        long: !dummy && !fixed && isLongActive(row, this.now),
        partners: partnersOf(key).map(k => `“${featureTitle(k)}”`),
        text: featureText(key, needs),
      };
    });
  });
  protected readonly longActive = computed(
    () => this.rows().filter(f => f.long).length,
  );
  private readonly filtered = computed(
    () =>
      this.onlyLong() ||
      Object.values(this.chosen()).some(choice => choice !== 'all'),
  );
  protected readonly narrowed = computed(
    () => this.filtered() || !!this.query().trim(),
  );
  /** The flags that pass the filters, before the search. */
  private readonly passed = computed(() => {
    const chosen = this.chosen();
    const onlyLong = this.onlyLong();
    const checks = (Object.keys(FILTERS) as FilterName[]).map(
      name => (FILTERS[name] as Choices)[chosen[name]].has,
    );
    return this.rows().filter(
      f => (!onlyLong || f.long) && checks.every(has => has(f)),
    );
  });
  private readonly search = computed(() =>
    searchFeatures(this.passed(), this.query()),
  );
  protected readonly summary = computed(() => {
    const { found, exact } = this.search();
    if (!found.length) return 'No flag matches.';
    if (!exact)
      return 'No flag matches all these words: perhaps there is no such feature yet. The closest:';
    const on = found.filter(f => f.enabled).length;
    return `${found.length} ${found.length === 1 ? 'flag' : 'flags'}, ${on} on`;
  });
  /** One list instead of the tree: for a search, for another order, for a few flags. */
  protected readonly flat = computed(() => {
    const { found } = this.search();
    const sort = this.sort();
    if (sort === 'changed')
      return [...found].sort((a, b) =>
        (b.changedAt ?? '').localeCompare(a.changedAt ?? ''),
      );
    if (sort === 'name')
      return [...found].sort((a, b) => a.title.localeCompare(b.title));
    const few = this.filtered() && found.length <= FEW;
    return this.query().trim() || few ? found : undefined;
  });
  protected readonly tree = computed(() => {
    const rows = this.rows();
    const passed = new Set(this.passed());
    const filtered = this.filtered();
    const count = (all: typeof rows, found: number) =>
      filtered
        ? `${found} found`
        : `${all.filter(f => f.enabled).length} of ${all.length} on`;
    const counted = new Set<FeatureArea>();
    return FEATURE_SECTIONS.map(section => {
      const inSection = rows.filter(f => section.pages.includes(f.page));
      const pages = section.pages
        .map(page => {
          const all = inSection.filter(f => f.page === page);
          const found = all.filter(f => passed.has(f));
          return {
            title: page.title,
            closed: all.some(f => f.closed),
            rows: found,
            count: count(all, found.length),
          };
        })
        .filter(p => p.rows.length);
      const found = pages.reduce((sum, p) => sum + p.rows.length, 0);
      const { title, area } = section;
      return { title, area, pages, count: count(inSection, found) };
    })
      .filter(s => s.pages.length)
      .map(s => {
        // The first section of an area carries its name
        const first = !counted.has(s.area);
        counted.add(s.area);
        const inArea = rows.filter(f => f.area === s.area);
        const found = inArea.filter(f => passed.has(f)).length;
        return { ...s, areaCount: first ? count(inArea, found) : '' };
      });
  });

  constructor() {
    this.service
      .list()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.loaded.set(true);
        this.stored.set(new Map(result.value.map(r => [r.key, r])));
      });
  }

  protected narrow(name: FilterName, choice: string) {
    this.chosen.update(before => ({ ...before, [name]: choice }));
  }

  protected pickArea(label: string) {
    const [area] = Object.entries(FILTERS.area).find(
      ([, a]) => a.label === label,
    )!;
    this.narrow('area', area);
  }

  /** The keyboard of a phone takes half of the screen: the results get the other half. */
  protected toTop(input: HTMLElement) {
    if (globalThis.matchMedia?.('(max-width: 600px)').matches)
      input.scrollIntoView({ block: 'start' });
  }

  protected reset() {
    this.query.set('');
    this.chosen.set(NO_FILTER);
    this.onlyLong.set(false);
  }

  protected toggle(what: string) {
    this.open.update(before => {
      const open = new Set(before);
      if (!open.delete(what)) open.add(what);
      return open;
    });
  }

  protected turn(key: FeatureKey, input: HTMLInputElement) {
    this.change(key, { enabled: input.checked }, () => {
      input.checked = this.stored().get(key)!.enabled;
    });
  }

  protected choose(key: FeatureKey, select: HTMLSelectElement) {
    const audience = select.value as FeatureAudience;
    this.change(key, { audience }, () => {
      select.value = this.stored().get(key)!.audience;
    });
  }

  /** On and seen by these in one step: first only the admin tries it, then everyone gets it. */
  protected turnOnFor(key: FeatureKey, audience: FeatureAudience) {
    this.change(key, { enabled: true, audience }, () => undefined);
  }

  /** Made up data does not reach the players by accident: asked about first. */
  private change(
    key: FeatureKey,
    input: FeatureAudienceInput,
    back: () => void,
  ) {
    const { enabled, audience } = { ...this.stored().get(key)!, ...input };
    const wide = enabled && isInAudience(['USER'], audience);
    if (!this.build[key].dummy || !wide) return this.save(key, input, back);
    const data: ConfirmDialogData = {
      title: 'This feature shows made up data',
      text: `“${featureTitle(key)}” (${pageOf(key)?.title}) has no real data yet. Show it to: ${LABELS[audience].toLowerCase()}?`,
      confirmLabel: 'Show it',
    };
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((yes?: boolean) => {
        if (yes) this.save(key, input, back);
        else back();
      });
  }

  /** Saved at once; on a refusal the choice goes back and the reason is said. */
  private save(key: FeatureKey, input: FeatureAudienceInput, back: () => void) {
    this.wait(key, true);
    this.error.set('');
    this.service
      .set(key, input)
      .pipe(toResult())
      .subscribe(result => {
        this.wait(key, false);
        if (!result.ok) {
          back();
          return this.error.set(apiErrorMessage(result.error));
        }
        this.stored.update(before => new Map(before).set(key, result.value));
        // The admin sees the change on the own site at once
        this.auth.loadFeatures();
      });
  }

  private wait(key: FeatureKey, on: boolean) {
    this.saving.update(before => {
      const saving = new Set(before);
      if (on) saving.add(key);
      else saving.delete(key);
      return saving;
    });
  }
}
