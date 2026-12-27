import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { displayName, nameHint } from '@sfl/domain';
import type { Profile } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { ProfileService } from '../api/profile.service';
import { PROFILE_TEXTS } from '../i18n';

const CHOICES = ['show', 'hide'] as const;

/**
 * Whether the site shows my surname (S10.168) or my nickname (S10.218): shown until I hide it.
 * Saved at once, apart from the form around it, and the hint shows my name as everybody reads it now.
 */
@Component({
  selector: 'sfl-name-choice',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="k-field">
      <span class="k-label">{{ t().label }}</span>
      <sfl-segmented
        [label]="t().label"
        [options]="choices"
        [labels]="t().choices"
        [value]="hidden() ? 'hide' : 'show'"
        (changed)="choose($event === 'hide')"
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
export class NameChoiceComponent {
  readonly part = input.required<'surname' | 'nickname'>();
  readonly profile = input.required<Profile>();
  readonly saved = output<Profile>();

  private readonly api = inject(ProfileService);
  protected readonly t = computed(() => PROFILE_TEXTS()[this.part()]);
  protected readonly choices = CHOICES;
  protected readonly error = signal('');
  private readonly saving = signal(false);
  protected readonly hidden = computed(() =>
    this.part() === 'surname'
      ? this.profile().surnameHidden
      : this.profile().nicknameHidden,
  );
  /** The nickname is read in the hint at the name, so its example is the whole hint. */
  protected readonly seen = computed(() => {
    if (this.part() === 'surname') return displayName(this.profile(), 'site');
    const { name, nickname, surname } = nameHint(this.profile(), 'site');
    return [name, nickname && `«${nickname}»`, surname]
      .filter(Boolean)
      .join(' ');
  });

  protected choose(hidden: boolean) {
    if (this.saving() || hidden === this.hidden()) return;
    this.saving.set(true);
    this.error.set('');
    (this.part() === 'surname'
      ? this.api.setSurnameHidden(hidden)
      : this.api.setNicknameHidden(hidden)
    )
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.saved.emit(result.value);
      });
  }
}
