import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import { DISK_SAFE_SHARE, diskShare, mediaPlan } from '@sfl/domain';
import {
  SERVER_RANGES,
  type ServerHistory,
  type ServerRange,
} from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import {
  catchError,
  combineLatest,
  filter,
  interval,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { ServerLoadService } from '../api/server-load.service';
import { space } from '../model/media-bulk';
import { photoSize, placeFor, STORE_NAMES } from '../model/server-plan';
import { UsageChartComponent } from './usage-chart.component';
import { dateTimeText } from '@shared/lib/dates';

const MB = 1024 ** 2;
const HOUR = 3600;
const RANGE_NAMES: Record<ServerRange, string> = {
  hour: 'Hour',
  day: 'Day',
  week: 'Week',
  month: 'Month',
};
type Point = ServerHistory['points'][number];
/** The graphs in the order of the panel of the hoster; the last one tells when the disk fills up. */
const CHARTS: readonly {
  name: string;
  percent: boolean;
  lines: readonly string[];
  values: (point: Point) => readonly number[];
}[] = [
  { name: 'Processor', percent: true, lines: [], values: p => [p.cpu] },
  { name: 'Memory', percent: true, lines: [], values: p => [p.memory] },
  {
    name: 'Network of the site',
    percent: false,
    lines: ['In', 'Out'],
    values: p => [p.netIn, p.netOut],
  },
  {
    name: 'Disk activity',
    percent: false,
    lines: ['Read', 'Write'],
    values: p => [p.diskRead, p.diskWrite],
  },
  { name: 'Disk filled', percent: true, lines: [], values: p => [p.disk] },
];
const EVERY_MINUTE = 60_000;
/** The numbers of the calculator: ten years of Saturdays, as the owner asked (S9.3). */
const FIELDS = [
  { key: 'weeks', name: 'Games (weeks)', value: 520, max: 5000 },
  { key: 'photos', name: 'Photos per game', value: 10, max: 500 },
  // What the owner agreed to, and what the script makes at most (S15.20)
  { key: 'videos', name: 'Minutes of video per game', value: 10, max: 500 },
  // A photo straight from a phone; the copies as S15.12 supposes
  { key: 'originalMb', name: 'One photo, MB', value: 4, max: 100 },
  { key: 'copiesMb', name: 'Its copies, MB', value: 1, max: 100 },
  { key: 'videoMb', name: 'One minute, MB', value: 20, max: 1000 },
] as const;
type Field = (typeof FIELDS)[number]['key'];
const EMPTY: ServerHistory = { step: 1, points: [] };

/**
 * The machine of the site (S9.3): how full it is, how it was loaded, and whether the photos and
 * videos of many years fit on its disk.
 */
@Component({
  selector: 'sfl-admin-server-page',
  imports: [UsageChartComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tiles,
    .charts,
    .fields {
      display: grid;
      gap: var(--sfl-gap);
    }
    .tiles {
      list-style: none;
      margin: 0;
      padding: 0;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
    }
    .tiles li {
      padding: 14px 16px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .tiles .l {
      font-size: 12px;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .tiles .v {
      font: 700 31px/1.15 var(--sfl-font-head);
    }
    .charts {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
      gap: 24px;
    }
    .fields {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr));
    }
    .scroll {
      overflow-x: auto;
    }
    .log {
      max-height: 320px;
      overflow: auto;
    }
    h3,
    p {
      margin: 0;
    }
    h3 {
      margin-bottom: 8px;
      font-size: 14px;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_SERVER'"
    >
      <sfl-page-head
        title="Server"
        lead="How full the machine of the site is, and what still fits on it."
      >
        <button
          sflBtn
          type="button"
          variant="ghost"
          (click)="refresh()"
        >
          Refresh
        </button>
      </sfl-page-head>

      @if (failed()) {
        <p
          class="k-callout"
          role="alert"
        >
          The server did not tell its load. Try Refresh.
        </p>
      } @else if (!status()) {
        <sfl-state kind="loading" />
      }
      @if (status(); as s) {
        @if (diskFull()) {
          <p
            class="k-callout"
            role="alert"
          >
            The disk is {{ percent(diskPart()) }} full. Free some space or take
            a larger plan: a full disk stops deploys, backups and uploads.
          </p>
        }
        <ul class="tiles">
          <li>
            <div class="l">Photos and videos</div>
            <div class="v">{{ space(albumBytes()) }}</div>
            <div class="k-small k-muted">
              of {{ space(s.media.limit) }} allowed · folder {{ s.media.dir }}
            </div>
          </li>
          <li>
            <div class="l">Whole disk</div>
            <div class="v">{{ percent(diskPart()) }}</div>
            <div class="k-small k-muted">
              {{ space(s.disk.used) }} used, {{ space(s.disk.free) }} free
            </div>
          </li>
          <li>
            <div class="l">Memory</div>
            <div class="v">{{ percent(s.memory.used / s.memory.total) }}</div>
            <div class="k-small k-muted">
              {{ space(s.memory.used) }} of {{ space(s.memory.total) }}
            </div>
          </li>
          <li>
            <div class="l">Processor</div>
            <div class="v">{{ percent(s.cpu.used / 100) }}</div>
            <div class="k-small k-muted">
              {{ s.cpu.cores }} cores · load {{ s.cpu.load.join(' / ') }}
            </div>
          </li>
          <li>
            <div class="l">The site itself</div>
            <div class="v">{{ space(s.app.memory) }}</div>
            <div class="k-small k-muted">
              @if (s.app.limit; as limit) {
                of {{ space(limit) }} of memory ·
              }
              up {{ age(s.app.uptime) }}, machine {{ age(s.uptime) }}
            </div>
          </li>
        </ul>

        <sfl-card
          flag="FF_ADMIN_PAGE_SERVER"
          title="Load over time"
        >
          <sfl-segmented
            label="Range"
            [options]="rangeNames"
            [value]="rangeName()"
            (changed)="pickRange($event)"
          />
          @if (!history().points.length) {
            <sfl-state
              title="No samples yet"
              text="The load is written down every minute; the graphs start with the first sample."
            />
          } @else {
            <div class="charts">
              @for (c of charts(); track c.name) {
                <section>
                  <h3>{{ c.name }}</h3>
                  <sfl-usage-chart
                    [label]="c.name"
                    [lines]="c.lines"
                    [percent]="c.percent"
                    [points]="c.points"
                    [step]="history().step"
                  />
                </section>
              }
            </div>
            <details>
              <summary>Show as a table</summary>
              <div class="log">
                <table class="k-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Disk</th>
                      <th>Memory</th>
                      <th>Processor</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (p of newestFirst(); track p.at) {
                      <tr>
                        <td>{{ when(p.at) }}</td>
                        <td>{{ p.disk }}%</td>
                        <td>{{ p.memory }}%</td>
                        <td>{{ p.cpu }}%</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </details>
          }
        </sfl-card>

        <sfl-card
          flag="FF_ADMIN_PAGE_SERVER"
          title="What is on the disk"
        >
          <div class="scroll">
            <table class="k-table">
              <thead>
                <tr>
                  <th>What</th>
                  <th>Files</th>
                  <th>Size</th>
                </tr>
              </thead>
              <tbody>
                @for (r of contents(); track r.name) {
                  <tr>
                    <td>{{ r.name }}</td>
                    <td>{{ r.files ?? '—' }}</td>
                    <td>{{ space(r.bytes) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="k-hint">
            The photos are counted only in {{ s.media.dir }} (MEDIA_DIR). The
            album may take up to {{ space(s.media.limit) }} (MEDIA_LIMIT_GB).
            @if (s.database; as db) {
              The database takes {{ space(db.storage + db.indexes) }} on its own
              host.
            }
          </p>
        </sfl-card>

        <sfl-card
          flag="FF_ADMIN_PAGE_SERVER"
          title="Will the archive fit"
        >
          <div class="fields">
            @for (f of fields; track f.key) {
              <div class="k-field">
                <label [for]="'plan-' + f.key">{{ f.name }}</label>
                <input
                  class="k-input"
                  type="number"
                  min="0"
                  step="any"
                  [id]="'plan-' + f.key"
                  [max]="f.max"
                  [value]="plan()[f.key]"
                  (input)="setPlan(f.key, f.max, $any($event.target).value)"
                />
              </div>
            }
          </div>
          <div class="scroll">
            <table class="k-table">
              <caption class="k-visually-hidden">
                The space for the archive by the way it is kept
              </caption>
              <thead>
                <tr>
                  <th>How it is kept</th>
                  <th>Takes</th>
                  <th>The disk after it</th>
                  <th>Fits</th>
                </tr>
              </thead>
              <tbody>
                @for (o of options(); track o.store) {
                  <tr>
                    <td>{{ o.name }}</td>
                    <td>{{ space(o.bytes) }}</td>
                    <td>{{ percent(o.place.share) }}</td>
                    <td>
                      @if (o.place.fits) {
                        <sfl-badge tone="accent">
                          On the disk of today
                        </sfl-badge>
                      } @else if (o.place.plan; as p) {
                        <sfl-badge tone="neg">No</sfl-badge>
                        VPS {{ p.name }}, {{ space(p.disk) }}, {{ p.price }} a
                        month
                      } @else {
                        <sfl-badge tone="neg">No</sfl-badge>
                        needs a storage of its own
                      }
                      @if (o.overLimit) {
                        <div class="k-small k-muted">
                          MEDIA_LIMIT_GB must be raised
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="k-hint">
            {{ archive().photos }} photos and {{ archive().videos }} minutes of
            video on top of what is on the disk now.
            @if (size(); as z) {
              The mean photo of the album today: {{ mb(z.original) }} MB and
              {{ mb(z.copies) }} MB of copies.
            }
            A fifth of the disk stays free. Prices of mvps.net on 24 December
            2026.
          </p>
        </sfl-card>
      }
    </div>
  `,
})
export class AdminServerPageComponent {
  private readonly api = inject(ServerLoadService);
  protected readonly space = space;
  protected readonly fields = FIELDS;
  protected readonly rangeNames = SERVER_RANGES.map(r => RANGE_NAMES[r]);

  private readonly asked = signal(0);
  protected readonly failed = signal(false);
  private readonly range = signal<ServerRange>('hour');
  protected readonly rangeName = computed(() => RANGE_NAMES[this.range()]);

  protected readonly status = toSignal(
    toObservable(this.asked).pipe(
      switchMap(() =>
        this.api.status().pipe(
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of(undefined);
          }),
        ),
      ),
    ),
  );
  protected readonly history = toSignal(
    combineLatest([toObservable(this.range), toObservable(this.asked)]).pipe(
      switchMap(([range]) =>
        this.api.history(range).pipe(
          catchError(() => {
            this.failed.set(true);
            return of(EMPTY);
          }),
        ),
      ),
    ),
    { initialValue: EMPTY },
  );

  protected readonly diskPart = computed(() => {
    const s = this.status();
    return s ? diskShare(s.disk) : 0;
  });
  protected readonly diskFull = computed(
    () => this.diskPart() >= DISK_SAFE_SHARE,
  );

  protected readonly charts = computed(() =>
    CHARTS.map(chart => ({
      ...chart,
      points: this.history().points.map(p => ({
        at: p.at,
        values: chart.values(p),
      })),
    })),
  );
  protected readonly newestFirst = computed(() =>
    [...this.history().points].reverse(),
  );

  /** What the limit of the album counts: the photos, their copies, the videos. */
  protected readonly albumBytes = computed(() => {
    const media = this.status()?.media;
    return media
      ? media.originals.bytes + media.copies.bytes + media.videos.bytes
      : 0;
  });

  protected readonly contents = computed(() => {
    const s = this.status();
    if (!s) return [];
    const { originals, copies, videos, avatars, unknown } = s.media;
    const ours = [originals, copies, videos, avatars, unknown].reduce(
      (sum, kind) => sum + kind.bytes,
      0,
    );
    return [
      { name: 'Photos as uploaded', ...originals },
      { name: 'Copies for the site', ...copies },
      { name: 'Videos and their pictures', ...videos },
      { name: 'Avatars', ...avatars },
      { name: 'Files without a photo in the album', ...unknown },
      {
        name: 'The rest: the system, Docker, other projects',
        files: null,
        bytes: Math.max(0, s.disk.used - ours),
      },
    ];
  });

  protected readonly plan = signal<Record<Field, number>>({
    weeks: FIELDS[0].value,
    photos: FIELDS[1].value,
    videos: FIELDS[2].value,
    originalMb: FIELDS[3].value,
    copiesMb: FIELDS[4].value,
    videoMb: FIELDS[5].value,
  });
  protected readonly size = computed(() => {
    const s = this.status();
    return s ? photoSize(s.media) : null;
  });
  protected readonly archive = computed(() => {
    const plan = this.plan();
    return mediaPlan({
      weeks: plan.weeks,
      photosPerGame: plan.photos,
      videosPerGame: plan.videos,
      originalBytes: plan.originalMb * MB,
      copiesBytes: plan.copiesMb * MB,
      videoBytes: plan.videoMb * MB,
    });
  });
  protected readonly options = computed(() => {
    const s = this.status();
    if (!s) return [];
    const album = this.albumBytes();
    return this.archive().options.map(o => ({
      ...o,
      name: STORE_NAMES[o.store],
      place: placeFor(o.bytes, s.disk),
      overLimit: album + o.bytes > s.media.limit,
    }));
  });

  constructor() {
    // A tab nobody looks at asks nothing
    interval(EVERY_MINUTE)
      .pipe(
        filter(() => !document.hidden),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.refresh());
  }

  protected refresh(): void {
    this.asked.update(n => n + 1);
  }

  protected pickRange(name: string): void {
    const range = SERVER_RANGES.find(r => RANGE_NAMES[r] === name);
    if (range) this.range.set(range);
  }

  protected setPlan(key: Field, max: number, text: string): void {
    const value = Math.min(max, Math.max(0, Number(text) || 0));
    this.plan.update(plan => ({ ...plan, [key]: value }));
  }

  protected percent(part: number): string {
    return `${Math.round(part * 100)}%`;
  }

  protected mb(bytes: number): string {
    return (bytes / MB).toFixed(1);
  }

  protected age(seconds: number): string {
    const hours = Math.floor(seconds / HOUR);
    return hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} h`;
  }

  protected when(iso: string): string {
    return dateTimeText(iso);
  }
}
