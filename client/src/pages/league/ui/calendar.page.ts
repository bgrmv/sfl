import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { GAME_HOURS, saturdaysOfSeason, seasonOf } from '@sfl/domain';
import type { SkippedWeek } from '@sfl/schemas';
import { addMonths, isSameMonth } from 'date-fns';
import { catchError, of, startWith, switchMap } from 'rxjs';
import { GameService, gamesCalendarLinks, GamesStore } from '@entities/game';
import { monthCells, nextSaturday } from '@shared/lib/dates/saturdays';
import { KIT } from '@shared/ui/kit';
import { dayText, monthTitle, utcDay } from '@shared/lib/dates';

/**
 * Calendar. LIVE (FF_PUBLIC_CALENDAR_PAGE): the Saturdays of the month are computed (the league plays
 * every Saturday), the played games come from GamesStore, the skipped weeks and the subscription
 * from the server (S10.185). DUMMY: birthdays, votes and
 * "on this day" entries of the list (`FF_PUBLIC_CALENDAR_EVENTS`).
 */
@Component({
  selector: 'sfl-calendar-page',
  imports: [...KIT],
  providers: [GameService, GamesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .off {
      text-decoration: line-through;
    }
    .address {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <div
      class="k-page k-page--wide k-page--tight"
      *sflFeature="'FF_PUBLIC_CALENDAR_PAGE'"
    >
      <sfl-page-head
        title="Calendar"
        lead="Every Saturday of the league: played, next and without a game."
      />
      <div class="k-grid-2">
        <sfl-card
          flag="FF_PUBLIC_CALENDAR_PAGE"
          [title]="label()"
        >
          <div class="k-row k-between">
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              aria-label="Previous month"
              (click)="shift(-1)"
            >
              ‹
            </button>
            <b class="k-head">{{ label() }}</b>
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              aria-label="Next month"
              (click)="shift(1)"
            >
              ›
            </button>
          </div>
          <sfl-month
            [cells]="cells()"
            [label]="label() + ': played, next, planned and skipped Saturdays'"
          />
          <div class="k-row k-small k-muted">
            <span>Played</span>
            <span>Next game</span>
            <span>Planned</span>
            <span class="off">No game</span>
          </div>
          @for (w of skippedLines(); track w.date) {
            <p class="k-small">{{ w.date }}: no game. {{ w.reason }}</p>
          }
        </sfl-card>
        <sfl-card
          flag="FF_PUBLIC_CALENDAR_PAGE"
          title="Games in your calendar"
        >
          <p>
            Subscribe once, and every Saturday of the season is in the calendar
            of your phone. Scores and weeks without a game update by themselves,
            usually within a day.
          </p>
          @if (hours) {
            <p>
              We play in {{ hours.place }}.
              <b>Be there by {{ hours.gather }},</b>
              the game starts at {{ hours.start }}.
            </p>
          }
          <div class="k-row">
            <a
              sflBtn
              [href]="links().webcal"
            >
              Open in my calendar
            </a>
            <a
              sflBtn
              variant="ghost"
              target="_blank"
              rel="noopener noreferrer"
              [href]="links().google"
            >
              Google Calendar
            </a>
            <button
              sflBtn
              variant="ghost"
              type="button"
              (click)="copy()"
            >
              Copy the link
            </button>
          </div>
          <p
            class="k-small address"
            role="status"
          >
            @switch (copied()) {
              @case ('yes') {
                Copied. Add it in your calendar as a calendar “from URL”.
              }
              @case ('no') {
                Copy it by hand: {{ links().feed }}
              }
            }
          </p>
          <p class="k-hint">
            iPhone and Mac: the first button. Android: open Google Calendar on a
            computer with the second one, then the games come to the phone too.
          </p>
          <div>
            <a
              sflBtn
              variant="ghost"
              size="sm"
              download
              [href]="links().next"
            >
              Add only the next game
            </a>
          </div>
        </sfl-card>
        <sfl-card
          *sflFeature="'FF_PUBLIC_CALENDAR_EVENTS'"
          flag="FF_PUBLIC_CALENDAR_EVENTS"
          title="Next 30 days"
        >
          <!-- DUMMY (FF_PUBLIC_CALENDAR_EVENTS): birthdays (S10.44) and ends of votes (S10.35) are made up -->
          <ul class="k-list">
            <li>
              <div style="width: 124px; text-align: center">
                <b
                  class="k-head"
                  style="font-size: 22px"
                >
                  {{ nextDay }}
                </b>
                <div class="k-eyebrow">{{ nextMonth }}</div>
              </div>
              <div class="k-grow">
                <b>Next game</b>
                <div class="k-muted k-small">
                  Every Saturday, in any weather
                </div>
              </div>
            </li>
            @for (u of upcoming; track u.t) {
              <li>
                <div style="width: 124px; text-align: center">
                  <b
                    class="k-head"
                    style="font-size: 22px"
                  >
                    {{ u.day }}
                  </b>
                  <div class="k-eyebrow">{{ u.month }}</div>
                </div>
                <div class="k-grow">
                  <b>{{ u.t }}</b>
                  <div class="k-muted k-small">{{ u.s }}</div>
                </div>
              </li>
            }
          </ul>
        </sfl-card>
      </div>
    </div>
  `,
})
export class CalendarPageComponent {
  private readonly service = inject(GameService);
  private readonly games = inject(GamesStore);
  private readonly today = new Date();
  protected readonly cursor = signal(
    new Date(this.today.getFullYear(), this.today.getMonth(), 1),
  );
  protected readonly label = computed(() => monthTitle(this.cursor()));
  private readonly next = nextSaturday(this.today);
  protected readonly nextDay = this.next.getDate();
  protected readonly nextMonth = monthTitle(this.next);

  /** All Saturdays of a month are in one season: it starts on the first Saturday of December. */
  private readonly season = computed(() => {
    const month = this.cursor();
    return seasonOf(
      new Date(Date.UTC(month.getFullYear(), month.getMonth(), 28)),
    );
  });
  private readonly skippedWeeks = toSignal(
    toObservable(this.season).pipe(
      switchMap(season =>
        this.service.skipped(season).pipe(
          startWith([]),
          // The month is there without them
          catchError(() => of([])),
        ),
      ),
    ),
    { initialValue: [] as SkippedWeek[] },
  );
  private readonly skipped = computed(() =>
    this.skippedWeeks().flatMap(({ season, number, reason }) => {
      const day = saturdaysOfSeason(season)[number - 1];
      return day ? [{ day: utcDay(day), reason }] : [];
    }),
  );
  protected readonly skippedLines = computed(() =>
    this.skipped()
      .filter(w => isSameMonth(w.day, this.cursor()))
      .map(w => ({ date: dayText(w.day), reason: w.reason })),
  );

  protected readonly hours = GAME_HOURS;
  protected readonly links = computed(() => gamesCalendarLinks());
  protected readonly copied = signal<'yes' | 'no' | null>(null);

  constructor() {
    effect(() => this.games.initGamesStore({ season: this.season() }));
  }

  protected async copy() {
    try {
      await navigator.clipboard.writeText(this.links().feed);
      this.copied.set('yes');
    } catch {
      this.copied.set('no');
    }
  }

  protected readonly cells = computed(() =>
    monthCells(
      this.cursor().getFullYear(),
      this.cursor().getMonth(),
      this.games
        .gamesEntities()
        .filter(g => g.status === 'published')
        .map(g => g.playedAt),
      this.today,
      this.skipped().map(w => w.day),
    ),
  );

  shift(by: number) {
    this.cursor.update(d => addMonths(d, by));
  }

  // DUMMY (FF_PUBLIC_CALENDAR_EVENTS)
  protected readonly upcoming = [
    { day: 19, month: 'November 2026', t: 'Lynx turns 32', s: 'Birthday' },
    {
      day: 24,
      month: 'November 2026',
      t: 'Vote ends',
      s: 'Clean sheet bonus for the goalkeeper',
    },
  ];
}
