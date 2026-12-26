import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { registrationInputSchema } from '@sfl/schemas';
import type { RegistrationStatus } from '@sfl/schemas';
import { apiErrorMessage, formIssueText } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';
import { switchMap } from 'rxjs';
import { RegistrationService } from '../api/registration.service';

/**
 * The registration form after Google (S8.20, ADR 0027): name and surname, the
 * suggestion of Google taken by a button and never filled in silently, the
 * consent to the privacy policy. No nickname: it is set later in the profile.
 */
@Component({
  selector: 'sfl-register-form',
  imports: [RouterLink, ...KIT],
  providers: [RegistrationService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sfl-state kind="loading" />
    } @else if (status()?.pending; as pending) {
      <form
        class="k-col"
        aria-labelledby="register-title"
        (submit)="$event.preventDefault(); send()"
      >
        <h2
          id="register-title"
          class="k-label"
        >
          Create your account
        </h2>
        <p class="k-small k-muted">
          Google account:
          <b>{{ pending.email }}</b>
          . Your name is shown next to your comments; the surname is seen only
          by the administrators.
        </p>
        @if (suggestion(); as s) {
          <div class="k-row">
            <span class="k-small">Google suggests: {{ s }}</span>
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="useSuggestion(pending)"
            >
              Use it
            </button>
          </div>
        }
        <div class="k-field">
          <label for="register-name">Name</label>
          <input
            id="register-name"
            class="k-input"
            autocomplete="given-name"
            maxlength="60"
            required
            [value]="name()"
            (input)="name.set($any($event.target).value)"
          />
        </div>
        <div class="k-field">
          <label for="register-surname">Surname</label>
          <input
            id="register-surname"
            class="k-input"
            autocomplete="family-name"
            maxlength="60"
            required
            [value]="surname()"
            (input)="surname.set($any($event.target).value)"
          />
        </div>
        <label class="k-row">
          <input
            type="checkbox"
            [checked]="consent()"
            (change)="consent.set($any($event.target).checked)"
          />
          <span>
            I agree to the
            <a
              [routerLink]="'/privacy' | sflPage"
              target="_blank"
            >
              privacy policy
            </a>
          </span>
        </label>
        @if (error(); as message) {
          <p
            class="k-hint"
            role="alert"
          >
            {{ message }}
          </p>
        }
        <button
          sflBtn
          type="submit"
          [disabled]="sending() || !ready()"
        >
          {{ sending() ? 'Creating…' : 'Create account' }}
        </button>
      </form>
    } @else {
      <sfl-state
        title="Nothing to finish here"
        [text]="
          status()?.open
            ? 'The registration has expired or was already used. Start again with Google.'
            : 'Registration is closed. Ask the administrator for access.'
        "
      >
        @if (status()?.open) {
          <a
            sflBtn
            [href]="startUrl"
          >
            Continue with Google
          </a>
        }
      </sfl-state>
    }
  `,
})
export class RegisterFormComponent {
  private readonly api = inject(RegistrationService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly startUrl = this.auth.googleSignInUrl();
  protected readonly status = signal<RegistrationStatus | null>(null);
  protected readonly loading = signal(true);
  protected readonly name = signal('');
  protected readonly surname = signal('');
  protected readonly consent = signal(false);
  protected readonly sending = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly suggestion = computed(() => {
    const s = this.status()?.pending?.suggested;
    return [s?.name, s?.surname].filter(Boolean).join(' ');
  });

  constructor() {
    this.api
      .status()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        result.match({
          ok: status => this.status.set(status),
          err: error => this.error.set(apiErrorMessage(error)),
        });
      });
  }

  protected useSuggestion(pending: NonNullable<RegistrationStatus['pending']>) {
    if (pending.suggested.name) this.name.set(pending.suggested.name);
    if (pending.suggested.surname) this.surname.set(pending.suggested.surname);
  }

  /** Create opens once the name, the surname and the consent are there. */
  protected readonly ready = computed(
    () =>
      registrationInputSchema.safeParse({
        name: this.name(),
        surname: this.surname(),
        consent: this.consent(),
      }).success,
  );

  protected send() {
    if (this.sending()) return;
    const parsed = registrationInputSchema.safeParse({
      name: this.name(),
      surname: this.surname(),
      consent: this.consent(),
    });
    if (!parsed.success) {
      this.error.set(formIssueText(parsed.error.issues[0]));
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    this.api
      .register(parsed.data)
      .pipe(
        switchMap(() => this.auth.refresh()),
        toResult(),
      )
      .subscribe(result => {
        this.sending.set(false);
        result.match({
          ok: () => void this.router.navigateByUrl('/profile'),
          err: error => this.error.set(apiErrorMessage(error)),
        });
      });
  }
}
