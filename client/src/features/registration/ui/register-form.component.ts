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
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { REGISTRATION_TEXTS } from '../i18n';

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
          {{ t().title }}
        </h2>
        <p class="k-small k-muted">
          {{ t().google }}
          <b>{{ pending.email }}</b>
          <br />
          {{ t().whoSees }}
        </p>
        @if (suggestion(); as s) {
          <div class="k-row">
            <span class="k-small">{{ t().suggests(s) }}</span>
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="useSuggestion(pending)"
            >
              {{ t().use }}
            </button>
          </div>
        }
        <div class="k-field">
          <label for="register-name">{{ words().name }}</label>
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
          <label for="register-surname">{{ words().surname }}</label>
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
            {{ t().agree }}
            <a
              [routerLink]="'/privacy' | sflPage"
              target="_blank"
            >
              {{ t().policy }}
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
          {{ sending() ? t().creating : t().create }}
        </button>
      </form>
    } @else {
      <sfl-state
        [title]="t().nothing"
        [text]="status()?.open ? t().expired : t().closed"
      >
        @if (status()?.open) {
          <a
            sflBtn
            [href]="startUrl"
          >
            {{ words().google }}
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

  protected readonly t = REGISTRATION_TEXTS;
  protected readonly words = ACCOUNT_TEXTS;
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
