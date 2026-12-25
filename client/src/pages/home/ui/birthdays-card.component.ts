import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { format, parseISO } from 'date-fns';
import type { MediaNames } from '@entities/media';
import { PlayersService } from '@entities/player';
import { toResult } from '@shared/api/to-result';
import { FeatureService, KIT } from '@shared/ui/kit';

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
      flag="FF_HOME_BIRTHDAYS"
      title="Birthdays"
    >
      @if (!answer()) {
        <sfl-state kind="loading" />
      } @else if (!answer()!.ok) {
        <sfl-state
          kind="error"
          title="Birthdays did not load"
          text="Open the page again a little later."
        />
      } @else {
        @for (b of today(); track b.playerId) {
          <p class="k-callout">
            <a
              class="k-link"
              [routerLink]="b.link"
            >
              Happy birthday, {{ b.name }}!
            </a>
            @if (b.turns) {
              Turns {{ b.turns }} today.
            }
          </p>
        }
        @if (ahead().length) {
          <span class="k-eyebrow">In the coming week</span>
          <ul class="k-list">
            @for (b of ahead(); track b.playerId) {
              <li class="row">
                <span class="k-grow">
                  <a
                    class="k-link"
                    [routerLink]="b.link"
                  >
                    {{ b.name }}
                  </a>
                  <div class="k-muted k-small">
                    {{ b.date }}
                    @if (b.turns) {
                      · turns {{ b.turns }}
                    }
                  </div>
                </span>
                <sfl-badge>{{ b.when }}</sfl-badge>
              </li>
            }
          </ul>
        } @else if (!today().length) {
          <sfl-state
            title="No birthdays in the coming week"
            text="A greeting appears here a week before the day, for players who chose to show it."
          />
        }
        @if (canShowOwn()) {
          <a
            class="k-link k-small"
            routerLink="/profile"
          >
            Show my birthday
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
              link: ['/players', b.playerId],
              date: format(parseISO(b.on), 'EEEE, d MMMM yyyy'),
              when: b.inDays === 1 ? 'Tomorrow' : `In ${b.inDays} days`,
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
    () =>
      this.signedIn() &&
      this.features.isOn('FF_PAGE_PROFILE') &&
      this.features.isOn('FF_PROFILE_BIRTHDAY'),
  );
}
