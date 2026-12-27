import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  signal,
} from '@angular/core';
import { accessRequestInputSchema } from '@sfl/schemas';
import { apiErrorMessage, formIssueText } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { ButtonDirective } from '@shared/ui/kit';
import { AccessRequestService } from '../../api/access-request.service';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { ACCESS_TEXTS } from '../../i18n';

/**
 * "No access yet?" under "Continue with Google" (S8.26): the name and the
 * Google address go to the administrator, who lets the person in with a role.
 */
@Component({
  selector: 'sfl-access-request',
  imports: [ButtonDirective],
  providers: [AccessRequestService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sent()) {
      <p
        class="k-callout"
        role="status"
      >
        {{ t().sent(sentTo()) }}
      </p>
    } @else if (!open()) {
      <button
        sflBtn
        variant="ghost"
        type="button"
        (click)="open.set(true)"
      >
        {{ t().open }}
      </button>
    } @else {
      <form
        aria-labelledby="access-request-title"
        (submit)="$event.preventDefault(); send()"
      >
        <h2
          id="access-request-title"
          class="k-label"
        >
          {{ t().title }}
        </h2>
        <div class="k-field">
          <label for="request-name">{{ words().name }}</label>
          <input
            id="request-name"
            class="k-input"
            autocomplete="given-name"
            required
            [value]="name()"
            (input)="name.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="request-surname">{{ words().surname }}</label>
          <input
            id="request-surname"
            class="k-input"
            autocomplete="family-name"
            required
            [value]="surname()"
            (input)="surname.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="request-nickname">{{ t().nickname }}</label>
          <input
            id="request-nickname"
            class="k-input"
            autocomplete="nickname"
            [value]="nickname()"
            (input)="nickname.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="request-email">{{ t().address }}</label>
          <input
            id="request-email"
            class="k-input"
            type="email"
            autocomplete="email"
            required
            [value]="email()"
            (input)="email.set($any($event.target).value)"
          />
          <span class="k-hint">
            {{ t().addressHint }}
          </span>
        </div>
        @if (error()) {
          <p
            class="k-callout"
            role="alert"
          >
            {{ error() }}
          </p>
        }
        <button
          sflBtn
          type="submit"
          [disabled]="sending() || !ready()"
        >
          {{ sending() ? t().sending : t().send }}
        </button>
      </form>
    }
  `,
})
export class AccessRequestComponent {
  private readonly requests = inject(AccessRequestService);

  protected readonly t = ACCESS_TEXTS;
  protected readonly words = ACCOUNT_TEXTS;
  protected readonly open = signal(false);
  protected readonly name = signal('');
  protected readonly surname = signal('');
  protected readonly nickname = signal('');
  protected readonly email = signal('');
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly sentTo = signal('');
  protected readonly error = signal('');

  /** Send opens once the name, the surname and a Google address are right. */
  protected readonly ready = computed(
    () =>
      accessRequestInputSchema.safeParse({
        name: this.name(),
        surname: this.surname(),
        nickname: this.nickname().trim() || null,
        email: this.email(),
      }).success,
  );

  protected send() {
    const parsed = accessRequestInputSchema.safeParse({
      name: this.name(),
      surname: this.surname(),
      nickname: this.nickname().trim() || null,
      email: this.email(),
    });
    if (!parsed.success) {
      return this.error.set(formIssueText(parsed.error.issues[0]));
    }
    this.sending.set(true);
    this.error.set('');
    this.requests
      .send(parsed.data)
      .pipe(toResult())
      .subscribe(result => {
        this.sending.set(false);
        if (!result.ok) {
          return this.error.set(apiErrorMessage(result.error));
        }
        this.sentTo.set(parsed.data.email);
        this.sent.set(true);
      });
  }
}
