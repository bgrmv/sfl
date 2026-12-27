import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type { MediaNames } from '@entities/media';
import { PlayersService } from '@entities/player';
import { toResult } from '@shared/api/to-result';
import { weekdayText } from '@shared/lib/dates';
import { FeatureService, KIT } from '@shared/ui/kit';
import { HOME_TEXTS } from '../i18n';

/** Greetings on the day and a week before it, of the players who agreed (S10.180). */
@Component({
  selector: 'sfl-birthdays-card',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .row {
      flex-wrap: nowrap;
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
          <p class="k-callout">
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
        }
        @if (ahead().length) {
          <span class="k-eyebrow">{{ t().week }}</span>
          <ul class="k-list">
            @for (b of ahead(); track b.playerId) {
              <li class="row">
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
                  &ngsp;
                  <div class="k-muted k-small">
                    {{ b.date }}
                    @if (b.turns) {
                      · {{ t().turns(b.turns) }}
                    }
                  </div>
                </span>
                <sfl-badge>{{ b.when }}</sfl-badge>
              </li>
            }
          </ul>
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
              date: weekdayText(b.on),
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
  protected readonly canShowOwn = computed(
    () => this.signedIn() && this.features.isOn('FF_PUBLIC_PROFILE_BIRTHDAY'),
  );
}
