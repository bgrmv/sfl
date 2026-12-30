import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { MediaNames } from '@entities/media';
import { PlayersService } from '@entities/player';
import { toResult } from '@shared/api/to-result';
import { monthName } from '@shared/lib/dates';
import { FeatureService, KIT } from '@shared/ui/kit';
import { HOME_TEXTS } from '../i18n';

/** The list is folded to so many people: four months may hold half of the league. */
const FOLDED = 8;

/** Greetings on the day, and who is next: this month and three more, by month (S10.180, S10.235). */
@Component({
  selector: 'sfl-birthdays-card',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .row {
      flex-wrap: nowrap;
    }
    .today {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .months {
      display: grid;
      gap: 12px;
    }
    .row sfl-badge {
      flex: none;
    }
  `,
  template: `
    <sfl-card
      flag="FF_PUBLIC_HOME_BIRTHDAYS"
      [title]="t().title"
    >
      @if (!answer()) {
        <sfl-state kind="loading" />
      } @else if (!answer()!.ok) {
        <sfl-state
          kind="error"
          [title]="t().failed"
          [text]="t().later"
        />
      } @else {
        @for (b of today(); track b.playerId) {
          <div class="k-callout today">
            <sfl-avatar
              [text]="b.letters"
              [src]="b.avatar"
            />
            <p>
              <a
                class="k-link"
                [routerLink]="['/players', b.playerId] | sflPage"
              >
                {{ t().happy(b.name) }}
              </a>
              @if (b.turns) {
                {{ t().turnsToday(b.turns) }}
              }
            </p>
          </div>
        }
        @if (ahead().length) {
          <div
            class="months"
            id="birthdays-ahead"
          >
            @for (m of months(); track m.month) {
              <section>
                <h3 class="k-eyebrow">{{ m.title }}</h3>
                <ul class="k-list">
                  @for (b of m.people; track b.playerId) {
                    <li class="row">
                      <sfl-avatar
                        [text]="b.letters"
                        [src]="b.avatar"
                      />
                      <span class="k-grow">
                        <a
                          class="k-link"
                          [routerLink]="['/players', b.playerId] | sflPage"
                        >
                          <sfl-person-name
                            [of]="b.playerId"
                            [text]="b.name"
                          />
                        </a>
                        @if (b.turns) {
                          &ngsp;
                          <div class="k-muted k-small">
                            {{ t().turns(b.turns) }}
                          </div>
                        }
                      </span>
                      <sfl-badge>{{ b.when }}</sfl-badge>
                    </li>
                  }
                </ul>
              </section>
            }
          </div>
          @if (ahead().length > folded) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              aria-controls="birthdays-ahead"
              [attr.aria-expanded]="open()"
              (click)="open.set(!open())"
            >
              {{ open() ? t().less : t().all(ahead().length) }}
            </button>
          }
        } @else if (!today().length) {
          <sfl-state
            [title]="t().empty"
            [text]="t().emptyText"
          />
        }
        @if (canShowOwn()) {
          <a
            *sflPage="'/profile'"
            class="k-link k-small"
            routerLink="/profile"
          >
            {{ t().own }}
          </a>
        }
      }
    </sfl-card>
  `,
})
export class BirthdaysCardComponent {
  /** The names of the players as the page shows them, by id. */
  readonly names = input.required<MediaNames>();
  readonly signedIn = input(false);

  protected readonly t = computed(() => HOME_TEXTS().birthdays);
  private readonly features = inject(FeatureService);
  protected readonly answer = toSignal(
    inject(PlayersService).birthdays().pipe(toResult()),
  );

  private readonly shown = computed(() => {
    const answer = this.answer();
    if (!answer?.ok) return [];
    return answer.value.flatMap(b => {
      const person = this.names().get(b.playerId);
      return person
        ? [
            {
              ...b,
              name: person.label,
              letters: person.letters ?? '',
              avatar: person.avatar ?? null,
              when:
                b.inDays === 1 ? this.t().tomorrow : this.t().inDays(b.inDays),
            },
          ]
        : [];
    });
  });
  protected readonly today = computed(() =>
    this.shown().filter(b => b.inDays === 0),
  );
  protected readonly ahead = computed(() =>
    this.shown().filter(b => b.inDays > 0),
  );
  protected readonly folded = FOLDED;
  protected readonly open = signal(false);
  /** The nearest first, so a month comes once: four months never hold the same one twice. */
  protected readonly months = computed(() => {
    const people = this.open() ? this.ahead() : this.ahead().slice(0, FOLDED);
    return [...new Set(people.map(b => b.on.slice(0, 7)))].map(month => ({
      month,
      title: monthName(Number(month.slice(5)) - 1),
      people: people.filter(b => b.on.startsWith(month)),
    }));
  });
  protected readonly canShowOwn = computed(
    () => this.signedIn() && this.features.isOn('FF_PUBLIC_PROFILE_BIRTHDAY'),
  );
}
