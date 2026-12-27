import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { displayName } from '@sfl/domain';
import type { Profile } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { ProfileService } from '../api/profile.service';
import { PROFILE_TEXTS } from '../i18n';

const CHOICES = ['whole', 'letter'] as const;

/**
 * Whether the site shows my surname (S10.168): open until I hide it. Saved at once, apart from the
 * form around it, and the hint shows my name as everybody reads it now.
 */
@Component({
  selector: 'sfl-surname-choice',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="k-field">
      <span class="k-label">{{ t().label }}</span>
      <sfl-segmented
        [label]="t().label"
        [options]="choices"
        [labels]="t().choices"
        [value]="profile().surnameHidden ? 'letter' : 'whole'"
        (changed)="choose($event === 'letter')"
      />
      <span
        class="k-hint"
        role="status"
      >
        {{ t().seen(seen()) }}
      </span>
      @if (error()) {
        <span
          class="k-hint"
          role="alert"
        >
          {{ error() }}
        </span>
      }
    </div>
  `,
})
export class SurnameChoiceComponent {
  readonly profile = input.required<Profile>();
  readonly saved = output<Profile>();

  private readonly api = inject(ProfileService);
  protected readonly t = computed(() => PROFILE_TEXTS().surname);
  protected readonly choices = CHOICES;
  protected readonly error = signal('');
  private readonly saving = signal(false);
  protected readonly seen = computed(() => displayName(this.profile(), 'site'));

  protected choose(hidden: boolean) {
    if (this.saving() || hidden === this.profile().surnameHidden) return;
    this.saving.set(true);
    this.error.set('');
    this.api
      .setSurnameHidden(hidden)
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.saved.emit(result.value);
      });
  }
}
