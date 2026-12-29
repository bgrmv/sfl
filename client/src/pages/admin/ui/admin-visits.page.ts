import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { VISIT_RANGES, type VisitRange } from '@sfl/schemas';
import { FeatureService, KIT } from '@shared/ui/kit';
import { catchError, of, switchMap, tap } from 'rxjs';
import { VisitsService } from '../api/visits.service';
import {
  barsOf,
  durationText,
  RANGE_NAMES,
  SECTION_NAMES,
} from '../model/visits';

/** Which sections of the site people open and where they stay; no people here, only sums (S9.4). */
@Component({
  selector: 'sfl-admin-visits-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .tiles {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .tiles li {
      padding: 14px 16px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .tiles .v {
      font: 700 31px/1.15 var(--sfl-font-head);
    }
    .plot {
      display: flex;
      height: 140px;
      border-bottom: 1px solid var(--sfl-border);
    }
    /* The whole slot answers the pointer, not only the painted part */
    .bar {
      display: flex;
      flex: 1 1 0;
      min-width: 0;
      align-items: flex-end;
      justify-content: center;
      padding: 0 1px;
    }
    .bar span {
      width: 100%;
      max-width: 24px;
      background: var(--sfl-accent);
      border-radius: 4px 4px 0 0;
    }
    .plot:hover .bar:not(.on) span {
      opacity: 0.55;
    }
    .foot {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      min-height: 20px;
      margin-top: 6px;
      font-size: 12px;
      color: var(--sfl-muted);
    }
    .foot b {
      color: var(--sfl-text);
    }
    .scroll {
      overflow-x: auto;
    }
    .log {
      max-height: 320px;
      overflow: auto;
    }
    /* On a phone the whole time does not fit; it is the first two columns multiplied */
    @media (max-width: 600px) {
      .wide {
        display: none;
      }
    }
    .share {
      height: 4px;
      margin-top: 4px;
      background: var(--sfl-accent);
      border-radius: 0 2px 2px 0;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_VISITS'"
    >
      <sfl-page-head
        title="Visits"
        lead="Which sections people open and where they stay. Only sums: who it was is not stored."
      />
      @if (!counting()) {
        <p class="k-callout">
          Counting is off. Turn it on in Feature flags: “Counting of visits”.
        </p>
      }
      <sfl-segmented
        label="Range"
        [options]="rangeNames"
        [value]="rangeName()"
        (changed)="pick($event)"
      />

      @if (failed()) {
        <p
          class="k-callout"
          role="alert"
        >
          The server did not tell the visits. Try again later.
        </p>
      } @else if (!report()) {
        <sfl-state kind="loading" />
      }
      @if (report(); as r) {
        <ul class="tiles">
          <li>
            <div class="k-small k-muted">Sections opened</div>
            <div class="v">{{ total().opens }}</div>
          </li>
          <li>
            <div class="k-small k-muted">Time on the site</div>
            <div class="v">{{ duration(total().seconds) }}</div>
          </li>
          <li>
            <div class="k-small k-muted">Active people, 7 days</div>
            <div class="v">{{ r.people.week }}</div>
          </li>
          <li>
            <div class="k-small k-muted">Active people, 30 days</div>
            <div class="v">{{ r.people.month }}</div>
          </li>
        </ul>
        <p class="k-hint">
          Active people are only those who signed in. Guests are in the openings
          and the time, but how many they are is not known.
        </p>

        @if (!rows().length) {
          <sfl-state
            title="No visits in this time"
            text="The first numbers appear as soon as somebody opens the site."
          />
        } @else {
          <sfl-card
            flag="FF_ADMIN_PAGE_VISITS"
            title="Sections"
          >
            <div class="scroll">
              <table class="k-table sections">
                <thead>
                  <tr>
                    <th>Section</th>
                    <th>Opened</th>
                    <th>Average time</th>
                    <th class="wide">Total time</th>
                  </tr>
                </thead>
                <tbody>
                  @for (s of rows(); track s.name) {
                    <tr>
                      <td>
                        {{ s.name }}
                        <div
                          class="share"
                          [style.width.%]="s.share"
                        ></div>
                      </td>
                      <td>{{ s.opens }}</td>
                      <td>{{ duration(s.mean) }}</td>
                      <td class="wide">{{ duration(s.seconds) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </sfl-card>

          <sfl-card
            flag="FF_ADMIN_PAGE_VISITS"
            [title]="byWeeks() ? 'Opened by weeks' : 'Opened by days'"
          >
            <div
              class="plot"
              role="img"
              [attr.aria-label]="summary()"
              (pointerleave)="active.set(null)"
            >
              @for (b of bars(); track b.when; let i = $index) {
                <div
                  class="bar"
                  [class.on]="active() === i"
                  (pointerenter)="active.set(i)"
                  (pointerdown)="active.set(i)"
                >
                  <span [style.height.%]="(b.opens / highest()) * 100"></span>
                </div>
              }
            </div>
            <div
              class="foot"
              aria-hidden="true"
            >
              @if (bars()[active() ?? -1]; as b) {
                <span>{{ b.when }}</span>
                <b>{{ b.opens }}</b>
              } @else {
                <span>{{ bars()[0].when }}</span>
                <span>Highest: {{ highest() }}</span>
              }
            </div>
            <details>
              <summary>Show as a table</summary>
              <div class="log">
                <table class="k-table">
                  <thead>
                    <tr>
                      <th>{{ byWeeks() ? 'Week' : 'Day' }}</th>
                      <th>Opened</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (b of newestFirst(); track b.when) {
                      <tr>
                        <td>{{ b.when }}</td>
                        <td>{{ b.opens }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </details>
          </sfl-card>
        }
      }
    </div>
  `,
})
export class AdminVisitsPageComponent {
  private readonly api = inject(VisitsService);
  private readonly features = inject(FeatureService);
  protected readonly duration = durationText;
  protected readonly rangeNames = VISIT_RANGES.map(r => RANGE_NAMES[r]);

  private readonly range = signal<VisitRange>('week');
  protected readonly rangeName = computed(() => RANGE_NAMES[this.range()]);
  protected readonly counting = computed(() =>
    this.features.isOn('FF_PUBLIC_SHELL_VISITS'),
  );
  protected readonly failed = signal(false);
  protected readonly active = signal<number | null>(null);

  protected readonly report = toSignal(
    toObservable(this.range).pipe(
      switchMap(range =>
        this.api.report(range).pipe(
          tap(() => this.failed.set(false)),
          catchError(() => {
            this.failed.set(true);
            return of(undefined);
          }),
        ),
      ),
    ),
  );

  protected readonly rows = computed(() => {
    const sections = this.report()?.sections ?? [];
    const most = Math.max(1, ...sections.map(s => s.opens));
    return sections.map(s => ({
      ...s,
      name: SECTION_NAMES[s.section],
      // Time may come a moment after midnight, when the opening was the day before
      mean: s.seconds / Math.max(1, s.opens),
      share: (s.opens / most) * 100,
    }));
  });
  protected readonly total = computed(() =>
    this.rows().reduce(
      (sum, s) => ({
        opens: sum.opens + s.opens,
        seconds: sum.seconds + s.seconds,
      }),
      { opens: 0, seconds: 0 },
    ),
  );

  protected readonly bars = computed(() => barsOf(this.report()?.days ?? []));
  protected readonly byWeeks = computed(
    () => this.bars().length < (this.report()?.days.length ?? 0),
  );
  protected readonly highest = computed(() =>
    Math.max(1, ...this.bars().map(b => b.opens)),
  );
  protected readonly newestFirst = computed(() => [...this.bars()].reverse());
  protected readonly summary = computed(
    () =>
      `Sections opened from ${this.bars()[0]?.when} to ${this.bars().at(-1)?.when}: ` +
      `${this.total().opens} in all, ${this.highest()} at most in one bar`,
  );

  protected pick(name: string): void {
    const range = VISIT_RANGES.find(r => RANGE_NAMES[r] === name);
    if (!range) return;
    this.active.set(null);
    this.range.set(range);
  }
}
