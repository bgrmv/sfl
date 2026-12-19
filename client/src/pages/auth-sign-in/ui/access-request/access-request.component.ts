import {
  ChangeDetectionStrategy,
  computed,
  Component,
  inject,
  signal,
} from '@angular/core';
import { accessRequestInputSchema } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { ButtonDirective } from '@shared/ui/kit';
import { AccessRequestService } from '../../api/access-request.service';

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
        Thank you. When the administrator lets you in, sign in with Google under
        {{ sentTo() }}.
      </p>
    } @else if (!open()) {
      <button
        sflBtn
        variant="ghost"
        type="button"
        (click)="open.set(true)"
      >
        No access yet? Request it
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
          Request access
        </h2>
        <div class="k-field">
          <label for="request-name">Name</label>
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
          <label for="request-surname">Surname</label>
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
          <label for="request-nickname">Nickname (if you have one)</label>
          <input
            id="request-nickname"
            class="k-input"
            autocomplete="nickname"
            [value]="nickname()"
            (input)="nickname.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="request-email">Your Google address</label>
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
            Seen only by the administrator. You will sign in with Google under
            it.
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
          {{ sending() ? 'Sending…' : 'Send the request' }}
        </button>
      </form>
    }
  `,
})
export class AccessRequestComponent {
  private readonly requests = inject(AccessRequestService);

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
      return this.error.set(
        parsed.error.issues[0]?.message ?? 'Check the form',
      );
    }
    this.sending.set(true);
    this.error.set('');
    this.requests
      .send(parsed.data)
      .pipe(toResult())
      .subscribe(result => {
        this.sending.set(false);
        if (!result.ok) {
          return this.error.set(
            result.error.code === 'TOO_MANY_REQUESTS'
              ? 'Too many attempts. Try again later.'
              : apiErrorMessage(result.error),
          );
        }
        this.sentTo.set(parsed.data.email);
        this.sent.set(true);
      });
  }
}
