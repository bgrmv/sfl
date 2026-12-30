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
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { PROFILE_TEXTS } from '../i18n';

const CHOICES: readonly BirthdayVisibility[] = ['hidden', 'day', 'age'];

/**
 * The own birth date and who is told (S10.180). The choice itself is behind a flag (S10.234):
 * without it the card still says who sees the date, and the stored choice stays as it is.
 */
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
      flag="FF_PUBLIC_PROFILE_BIRTHDAY"
      [title]="t().title"
    >
      @if (stored()) {
        <form
          class="fields"
          (submit)="$event.preventDefault(); save()"
        >
          <div class="k-field">
            <label for="birthday-date">{{ t().date }}</label>
            <sfl-date-input
              inputId="birthday-date"
              [label]="t().date"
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
                {{ t().wrong }}
              } @else {
                {{ t().empty }}
              }
            </span>
          </div>
          <div class="k-field">
            <span class="k-label">{{ t().show }}</span>
            <sfl-segmented
              *sflFeature="'FF_PUBLIC_PROFILE_BIRTHDAY_CHOICE'"
              [label]="t().show"
              aria-describedby="birthday-who"
              [options]="choices"
              [labels]="t().choices"
              [value]="visibility()"
              (changed)="pick($event)"
            />
            <span
              id="birthday-who"
              class="k-hint"
              aria-live="polite"
            >
              {{ needsDate() ? t().needed : t().whoSees[visibility()] }}
            </span>
          </div>
          <div class="k-row">
            <button
              sflBtn
              type="submit"
              [disabled]="!ready()"
            >
              {{ words().save }}
            </button>
            <span
              class="k-muted k-small"
              role="status"
            >
              {{ saved() && !changed() ? words().saved : '' }}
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

  protected readonly t = computed(() => PROFILE_TEXTS().birthday);
  protected readonly words = ACCOUNT_TEXTS;
  protected readonly choices = CHOICES;

  protected readonly stored = signal<Birthday | null>(null);
  protected readonly birthDate = signal('');
  /** The three parts are typed one by one: a half of a date is no mistake yet. */
  protected readonly left = signal(false);
  protected readonly visibility = signal<BirthdayVisibility>('day');
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal('');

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
  /** A stored date may always be emptied: there is no other way to take it off the site. */
  protected readonly ready = computed(
    () =>
      this.valid() &&
      this.changed() &&
      !(this.needsDate() && !this.stored()?.birthDate) &&
      !this.busy(),
  );

  constructor() {
    this.take(this.api.birthday());
  }

  protected type(date: string) {
    this.birthDate.set(date);
    this.left.set(false);
  }

  protected pick(choice: string) {
    this.visibility.set(choice as BirthdayVisibility);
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
