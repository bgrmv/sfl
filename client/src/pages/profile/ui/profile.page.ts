import type { Observable } from 'rxjs';
import { initials } from '@entities/player';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { profileInputSchema, type Profile } from '@sfl/schemas';
import { AvatarEditorComponent, type NewAvatar } from '@features/avatar-edit';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import {
  FeatureService,
  fanGamesText,
  KIT,
  pictureSource,
} from '@shared/ui/kit';
import { BirthdayCardComponent } from './birthday-card.component';
import { ClaimPlayerComponent } from './claim-player.component';
import { PreferencesCardComponent } from './preferences-card.component';
import { ProfileService } from '../api/profile.service';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { NameChoiceComponent } from './name-choice.component';
import { PROFILE_TEXTS } from '../i18n';

/**
 * Profile (S10.90, ADR 0027). LIVE: the own fields (edited here), what Google
 * said (read-only, next to them), the linked player and the accounts of
 * services, from `GET /me`; the birthday of a player (S10.180); the preferences
 * (S10.169). DUMMY (FF_PUBLIC_PROFILE_PAGE): the data export is S10.33, its button does
 * nothing yet.
 */
@Component({
  selector: 'sfl-profile-page',
  imports: [
    AvatarEditorComponent,
    BirthdayCardComponent,
    DateTextPipe,
    RouterLink,
    ClaimPlayerComponent,
    PreferencesCardComponent,
    NameChoiceComponent,
    ...KIT,
  ],
  providers: [ProfileService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      style="max-width:760px"
    >
      <sfl-page-head [title]="t().title" />
      @if (!user()) {
        <sfl-state
          [title]="t().signedOut"
          [text]="t().signedOutText"
        >
          <a
            sflBtn
            href="/sign-in"
          >
            {{ t().signIn }}
          </a>
        </sfl-state>
      } @else if (loading()) {
        <sfl-state kind="loading" />
      } @else if (profile(); as p) {
        @if (error()) {
          <p
            class="k-callout"
            role="alert"
          >
            {{ error() }}
          </p>
        }
        <sfl-card
          *sflFeature="'FF_PUBLIC_PROFILE_ACCOUNT'"
          flag="FF_PUBLIC_PROFILE_ACCOUNT"
          [title]="t().about.title"
        >
          <sfl-avatar-editor
            *sflFeature="'FF_PUBLIC_AVATAR_EDIT'"
            [label]="t().about.photo"
            [text]="initialsOf(p.name || '?')"
            [current]="p.avatar"
            [removable]="!!p.avatar"
            [busy]="savingPhoto()"
            (saved)="setPhoto($event)"
            (removed)="photoSaved(api.removeAvatar())"
          >
            @if (googlePhoto()) {
              <button
                sflBtn
                variant="ghost"
                type="button"
                [disabled]="savingPhoto()"
                (click)="photoSaved(api.takeGooglePhoto())"
              >
                {{ t().about.googlePhoto }}
              </button>
            }
          </sfl-avatar-editor>
          <form (submit)="$event.preventDefault(); save()">
            <div class="k-field">
              <label for="profile-name">{{ words().name }}</label>
              <input
                id="profile-name"
                class="k-input"
                autocomplete="given-name"
                required
                [value]="name()"
                (input)="name.set($any($event.target).value)"
              />
            </div>
            <div class="k-field">
              <label for="profile-surname">{{ words().surname }}</label>
              <input
                id="profile-surname"
                class="k-input"
                autocomplete="family-name"
                [value]="surname()"
                (input)="surname.set($any($event.target).value)"
              />
            </div>
            <div class="k-field">
              <label for="profile-nickname">{{ words().nickname }}</label>
              <input
                id="profile-nickname"
                class="k-input"
                autocomplete="nickname"
                [value]="nickname()"
                (input)="nickname.set($any($event.target).value)"
              />
              <span class="k-hint">
                {{ t().about.nicknameHint }}
              </span>
            </div>
            <div class="k-row">
              <button
                sflBtn
                type="submit"
                [disabled]="saving() || !ready()"
              >
                {{ words().save }}
              </button>
              @if (saved()) {
                <span
                  class="k-muted k-small"
                  role="status"
                >
                  {{ words().saved }}
                </span>
              }
            </div>
          </form>
          @if (p.surname) {
            <sfl-name-choice
              part="surname"
              [profile]="p"
              (saved)="profile.set($event)"
            />
          }
          @if (p.nickname) {
            <sfl-name-choice
              part="nickname"
              [profile]="p"
              (saved)="profile.set($event)"
            />
          }
          @for (i of p.identities; track i.provider) {
            <div class="k-row">
              @if (pictureSource(i.picture, 32); as picture) {
                <img
                  style="border-radius: var(--sfl-radius)"
                  [src]="picture.src"
                  alt=""
                  width="32"
                  height="32"
                  referrerpolicy="no-referrer"
                />
              }
              <span class="k-grow k-small">
                <b>{{ t().about.from(provider(i.provider)) }}</b>
                {{ t().about.readOnly }} {{ i.name || '—' }} ·
                {{ i.email || '—' }}
              </span>
            </div>
          }
          <div class="k-row">
            @for (r of p.roles; track r) {
              <sfl-badge>{{ r }}</sfl-badge>
            }
            <!-- A mark of the person, not a role (S10.141): it gives no rights -->
            @if (p.fanGames) {
              <sfl-fan-mark [text]="fanText(p.fanGames)" />
            }
          </div>
        </sfl-card>
        <sfl-card
          *sflFeature="'FF_PUBLIC_PROFILE_PLAYER'"
          flag="FF_PUBLIC_PROFILE_PLAYER"
          [title]="t().player.title"
        >
          @if (p.player; as pl) {
            <p>
              {{ t().player.linkedTo }}
              <b>
                <sfl-person-name
                  [name]="p.name"
                  [nickname]="p.nickname"
                  [surname]="p.surname"
                  [text]="pl.displayName"
                />
                <span
                  [textContent]="pl.number === null ? '' : ', № ' + pl.number"
                ></span>
              </b>
              <sfl-badge tone="accent">{{ t().player.linked }}</sfl-badge>
            </p>
            <a
              *sflPage="['/players', pl.id]"
              sflBtn
              [routerLink]="['/players', pl.id]"
            >
              {{ t().player.open }}
            </a>
          } @else {
            <sfl-claim-player *sflFeature="'FF_PUBLIC_PROFILE_CLAIM'" />
            @if (!features.isOn('FF_PUBLIC_PROFILE_CLAIM')) {
              <p class="k-muted">
                {{ t().player.none }}
              </p>
            }
          }
        </sfl-card>
        @if (p.player) {
          <sfl-birthday-card *sflFeature="'FF_PUBLIC_PROFILE_BIRTHDAY'" />
        }
        <sfl-card
          *sflFeature="'FF_PUBLIC_PROFILE_SIGN_IN'"
          flag="FF_PUBLIC_PROFILE_SIGN_IN"
          [title]="t().signInCard.title"
        >
          <ul class="k-list">
            @for (i of p.identities; track i.provider) {
              <li>
                <span class="k-grow">
                  {{ provider(i.provider) }}
                  <div class="k-muted k-small">
                    {{ t().signInCard.linked((i.linkedAt | sflDate) ?? '') }}
                    @if (i.lastSignInAt) {
                      ·
                      {{
                        t().signInCard.last((i.lastSignInAt | sflDate) ?? '')
                      }}
                    }
                  </div>
                </span>
              </li>
            } @empty {
              <li class="k-muted">{{ t().signInCard.none }}</li>
            }
          </ul>
          <p class="k-hint">
            {{ t().signInCard.hint }}
          </p>
        </sfl-card>
        <sfl-preferences-card *sflFeature="'FF_PUBLIC_PROFILE_PREFERENCES'" />
        <sfl-card [title]="t().leave.title">
          @if (isAdmin()) {
            <p class="k-muted">
              {{ t().leave.admin }}
            </p>
          } @else {
            <p class="k-small k-muted">
              {{ t().leave.text }}
            </p>
            @if (!confirming()) {
              <button
                sflBtn
                variant="danger"
                type="button"
                (click)="confirming.set(true)"
              >
                {{ t().leave.title }}
              </button>
            } @else {
              <div class="k-row">
                <button
                  sflBtn
                  variant="danger"
                  type="button"
                  [disabled]="leaving()"
                  (click)="leave()"
                >
                  {{ leaving() ? t().leave.deleting : t().leave.yes }}
                </button>
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  (click)="confirming.set(false)"
                >
                  {{ words().cancel }}
                </button>
              </div>
            }
          }
        </sfl-card>
      }
      <sfl-card
        *sflFeature="'FF_PUBLIC_PROFILE_PAGE'"
        flag="FF_PUBLIC_PROFILE_PAGE"
        [title]="t().data.title"
      >
        <p class="k-small k-muted">
          {{ t().data.text }}
        </p>
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            type="button"
          >
            {{ t().data.download }}
          </button>
        </div>
      </sfl-card>
    </div>
  `,
})
export class ProfilePageComponent {
  protected readonly t = PROFILE_TEXTS;
  protected readonly words = ACCOUNT_TEXTS;
  protected readonly fanText = fanGamesText;
  protected readonly api = inject(ProfileService);
  private readonly auth = inject(AuthService);
  protected readonly features = inject(FeatureService);
  private readonly router = inject(Router);
  protected readonly user = this.auth.user;
  protected readonly isAdmin = computed(
    () => this.user()?.roles?.includes('ADMIN') ?? false,
  );
  protected readonly confirming = signal(false);
  protected readonly leaving = signal(false);

  protected readonly profile = signal<Profile | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal('');
  protected readonly name = signal('');
  protected readonly surname = signal('');
  protected readonly nickname = signal('');

  constructor() {
    effect(() => {
      if (this.user()) this.load();
    });
  }

  private load() {
    this.api
      .get()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(result.value);
      });
  }

  private show(profile: Profile) {
    this.profile.set(profile);
    this.name.set(profile.name);
    this.surname.set(profile.surname);
    this.nickname.set(profile.nickname ?? '');
  }

  // ---- the own photo (S15.4)
  protected readonly initialsOf = initials;
  protected readonly pictureSource = pictureSource;
  protected readonly savingPhoto = signal(false);
  private readonly photoEditor = viewChild(AvatarEditorComponent);
  protected readonly googlePhoto = computed(() =>
    this.profile()?.identities.some(i => i.provider === 'google' && i.picture),
  );

  protected setPhoto({ file, crop }: NewAvatar) {
    this.photoSaved(this.api.setAvatar(file, crop));
  }

  protected photoSaved(answer: Observable<{ avatar: string | null }>) {
    this.savingPhoto.set(true);
    this.error.set('');
    answer.pipe(toResult()).subscribe(result => {
      this.savingPhoto.set(false);
      if (!result.ok) return this.error.set(apiErrorMessage(result.error));
      const { avatar } = result.value;
      this.profile.update(p => (p ? { ...p, avatar } : p));
      this.photoEditor()?.reset();
      // The picture in the header is the same photo
      const user = this.user();
      if (user) this.auth.setUser({ ...user, avatar });
    });
  }

  protected leave() {
    this.leaving.set(true);
    this.error.set('');
    this.api
      .leave()
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) {
          this.leaving.set(false);
          return this.error.set(apiErrorMessage(result.error));
        }
        // The account is gone: the sign-out only clears this browser
        this.auth.signOut().subscribe({
          complete: () => void this.router.navigateByUrl('/'),
          error: () => void this.router.navigateByUrl('/'),
        });
      });
  }

  protected provider(id: string): string {
    return id === 'google' ? 'Google' : id;
  }

  /** Save opens once the fields are right for the server (a nickname has 2 letters at least). */
  protected readonly ready = computed(
    () =>
      profileInputSchema.safeParse({
        name: this.name(),
        surname: this.surname(),
        nickname: this.nickname().trim() || null,
      }).success,
  );

  protected save() {
    this.saving.set(true);
    this.saved.set(false);
    this.error.set('');
    this.api
      .update({
        name: this.name().trim(),
        surname: this.surname().trim(),
        nickname: this.nickname().trim() || null,
      })
      .pipe(toResult())
      .subscribe(result => {
        this.saving.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(result.value);
        this.saved.set(true);
      });
  }
}
