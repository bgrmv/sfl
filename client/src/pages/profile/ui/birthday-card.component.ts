import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  birthdayInputSchema,
  type Birthday,
  type BirthdayVisibility,
} from '@sfl/schemas';
import type { Observable } from 'rxjs';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { ProfileService } from '../api/profile.service';

const CHOICES: Record<string, BirthdayVisibility> = {
  Hide: 'hidden',
  'Day and month': 'day',
  'With age': 'age',
};

const WHO_SEES: Record<BirthdayVisibility, string> = {
  hidden:
    'Nobody is told. Only you and the staff who keep the list of players see the date.',
  day: 'Everyone who opens the site sees the day and the month on the home page, from a week before. Your age and the year stay hidden.',
  age: 'Everyone who opens the site sees the day and how old you turn on the home page, from a week before.',
};

/** The own birth date and who is told (S10.180): hidden until the person chooses. */
@Component({
  selector: 'sfl-birthday-card',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .fields {
      display: grid;
      gap: 16px;
    }
  `,
  template: `
    <sfl-card
      flag="FF_PROFILE_BIRTHDAY"
      title="Birthday"
    >
      @if (stored()) {
        <form
          class="fields"
          (submit)="$event.preventDefault(); save()"
        >
          <div class="k-field">
            <label for="birthday-date">Date of birth</label>
            <sfl-date-input
              inputId="birthday-date"
              label="Date of birth"
              describedBy="birthday-date-hint"
              [invalid]="refused()"
              [value]="birthDate()"
              (valueChange)="type($event)"
              (committed)="left.set(true)"
            />
            <span
              id="birthday-date-hint"
              class="k-hint"
            >
              @if (refused()) {
                The whole date, between 1900 and today
              } @else {
                Leave it empty to remove the date.
              }
            </span>
          </div>
          <div class="k-field">
            <span class="k-label">Show on the site</span>
            <sfl-segmented
              label="Show on the site"
              aria-describedby="birthday-who"
              [options]="choices"
              [value]="choice()"
              (changed)="pick($event)"
            />
            <span
              id="birthday-who"
              class="k-hint"
              aria-live="polite"
            >
              {{
                needsDate()
                  ? 'Enter the date of birth to show it.'
                  : whoSees[visibility()]
              }}
            </span>
          </div>
          <div class="k-row">
            <button
              sflBtn
              type="submit"
              [disabled]="!ready()"
            >
              Save
            </button>
            <span
              class="k-muted k-small"
              role="status"
            >
              {{ saved() && !changed() ? 'Saved' : '' }}
            </span>
          </div>
        </form>
      } @else if (!error()) {
        <sfl-state kind="loading" />
      }
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
    </sfl-card>
  `,
})
export class BirthdayCardComponent {
  private readonly api = inject(ProfileService);

  protected readonly choices = Object.keys(CHOICES);
  protected readonly whoSees = WHO_SEES;

  protected readonly stored = signal<Birthday | null>(null);
  protected readonly birthDate = signal('');
  /** The three parts are typed one by one: a half of a date is no mistake yet. */
  protected readonly left = signal(false);
  protected readonly visibility = signal<BirthdayVisibility>('hidden');
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal('');

  protected readonly choice = computed(
    () => this.choices.find(c => CHOICES[c] === this.visibility()) ?? 'Hide',
  );
  private readonly input = computed(() => ({
    birthDate: this.birthDate() || null,
    visibility: this.visibility(),
  }));
  protected readonly valid = computed(
    () => birthdayInputSchema.safeParse(this.input()).success,
  );
  protected readonly refused = computed(() => this.left() && !this.valid());
  protected readonly needsDate = computed(
    () => !this.birthDate() && this.visibility() !== 'hidden',
  );
  protected readonly changed = computed(() => {
    const { birthDate, visibility } = this.input();
    const stored = this.stored();
    return birthDate !== stored?.birthDate || visibility !== stored?.visibility;
  });
  protected readonly ready = computed(
    () => this.valid() && this.changed() && !this.needsDate() && !this.busy(),
  );

  constructor() {
    this.take(this.api.birthday());
  }

  protected type(date: string) {
    this.birthDate.set(date);
    this.left.set(false);
  }

  protected pick(choice: string) {
    this.visibility.set(CHOICES[choice]);
  }

  protected save() {
    if (!this.ready()) return;
    this.take(this.api.setBirthday(this.input()), true);
  }

  private take(answer: Observable<Birthday>, saving = false) {
    this.busy.set(true);
    this.saved.set(false);
    this.error.set('');
    answer.pipe(toResult()).subscribe(result => {
      this.busy.set(false);
      if (!result.ok) return this.error.set(apiErrorMessage(result.error));
      this.stored.set(result.value);
      this.type(result.value.birthDate ?? '');
      this.visibility.set(result.value.visibility);
      this.saved.set(saving);
    });
  }
}
