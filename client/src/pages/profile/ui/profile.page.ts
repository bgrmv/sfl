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
import { DatePipe } from '@angular/common';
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
import { ClaimPlayerComponent } from './claim-player.component';
import { ProfileService } from '../api/profile.service';

/**
 * Profile (S10.90, ADR 0027). LIVE: the own fields (edited here), what Google
 * said (read-only, next to them), the linked player and the accounts of
 * services, from `GET /me`. DUMMY (FF_PROFILE_PAGE): preferences and the data
 * export are S10.33; their buttons do nothing yet.
 */
@Component({
  selector: 'sfl-profile-page',
  imports: [
    AvatarEditorComponent,
    DatePipe,
    RouterLink,
    ClaimPlayerComponent,
    ...KIT,
  ],
  providers: [ProfileService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      style="max-width:760px"
    >
      <sfl-page-head title="My profile" />
      @if (!user()) {
        <sfl-state
          title="You are not signed in"
          text="Sign in to see your profile."
        >
          <a
            sflBtn
            href="/sign-in"
          >
            Sign in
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
          *sflFeature="'FF_PROFILE_ACCOUNT'"
          flag="FF_PROFILE_ACCOUNT"
          title="About me"
        >
          <sfl-avatar-editor
            *sflFeature="'FF_AVATAR_EDIT'"
            label="My photo"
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
                Use my Google photo
              </button>
            }
          </sfl-avatar-editor>
          <form (submit)="$event.preventDefault(); save()">
            <div class="k-field">
              <label for="profile-name">Name</label>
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
              <label for="profile-surname">Surname</label>
              <input
                id="profile-surname"
                class="k-input"
                autocomplete="family-name"
                [value]="surname()"
                (input)="surname.set($any($event.target).value)"
              />
            </div>
            <div class="k-field">
              <label for="profile-nickname">Nickname</label>
              <input
                id="profile-nickname"
                class="k-input"
                autocomplete="nickname"
                [value]="nickname()"
                (input)="nickname.set($any($event.target).value)"
              />
              <span class="k-hint">
                Unique in the league. A linked player is shown by the player's
                nickname.
              </span>
            </div>
            <div class="k-row">
              <button
                sflBtn
                type="submit"
                [disabled]="saving() || !ready()"
              >
                Save
              </button>
              @if (saved()) {
                <span
                  class="k-muted k-small"
                  role="status"
                >
                  Saved
                </span>
              }
            </div>
          </form>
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
                <b>From {{ provider(i.provider) }}</b>
                (read-only): {{ i.name || '—' }} · {{ i.email || '—' }}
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
          *sflFeature="'FF_PROFILE_PLAYER'"
          flag="FF_PROFILE_PLAYER"
          title="My player"
        >
          @if (p.player; as pl) {
            <p>
              Linked to the player
              <b>{{ pl.nickname }}</b>
              @if (pl.number !== null) {
                , № {{ pl.number }}
              }
              <sfl-badge tone="accent">Linked</sfl-badge>
            </p>
            <a
              *sflPage="['/players', pl.id]"
              sflBtn
              [routerLink]="['/players', pl.id]"
            >
              Open my page
            </a>
          } @else {
            <sfl-claim-player *sflFeature="'FF_PROFILE_CLAIM'" />
            @if (!features.isOn('FF_PROFILE_CLAIM')) {
              <p class="k-muted">
                Not linked to a player. An admin links your account to your
                player.
              </p>
            }
          }
        </sfl-card>
        <sfl-card
          *sflFeature="'FF_PROFILE_SIGN_IN'"
          flag="FF_PROFILE_SIGN_IN"
          title="Sign-in"
        >
          <ul class="k-list">
            @for (i of p.identities; track i.provider) {
              <li>
                <span class="k-grow">
                  {{ provider(i.provider) }}
                  <div class="k-muted k-small">
                    linked {{ i.linkedAt | date: 'd MMM y' }}
                    @if (i.lastSignInAt) {
                      · last sign-in {{ i.lastSignInAt | date: 'd MMM y' }}
                    }
                  </div>
                </span>
              </li>
            } @empty {
              <li class="k-muted">No account of a service is linked yet.</li>
            }
          </ul>
          <p class="k-hint">
            The only way in cannot be disconnected. The address is hidden from
            other people.
          </p>
        </sfl-card>
        <sfl-card title="Delete my account">
          @if (isAdmin()) {
            <p class="k-muted">
              An administrator passes the role on before leaving, so the league
              is never left without one.
            </p>
          } @else {
            <p class="k-small k-muted">
              Your name, address and Google account are removed and you are
              signed out. Games and statistics stay in the league history, your
              comments stay under "Former user".
            </p>
            @if (!confirming()) {
              <button
                sflBtn
                variant="danger"
                type="button"
                (click)="confirming.set(true)"
              >
                Delete my account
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
                  {{ leaving() ? 'Deleting…' : 'Yes, delete my account' }}
                </button>
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  (click)="confirming.set(false)"
                >
                  Cancel
                </button>
              </div>
            }
          }
        </sfl-card>
      }
      <sfl-card
        *sflFeature="'FF_PROFILE_PAGE'"
        flag="FF_PROFILE_PAGE"
        title="Preferences"
      >
        <div class="k-field">
          <span class="k-label">Language</span>
          <sfl-segmented
            label="Language"
            [options]="['English', 'Latvian', 'Russian']"
            value="English"
          />
          <span class="k-hint">
            Latvian and Russian are planned; the choice is saved now so it
            applies when they appear.
          </span>
        </div>
        <div class="k-field">
          <span class="k-label">Birthday</span>
          <div class="k-row">
            <input
              class="k-input"
              style="width:80px"
              aria-label="Day"
              value="19"
            />
            <select
              class="k-select"
              style="width:140px"
              aria-label="Month"
            >
              <option>November</option>
            </select>
            <input
              class="k-input"
              style="width:100px"
              aria-label="Year"
              value="1994"
            />
          </div>
          <sfl-segmented
            label="Show"
            [options]="['Show day and month', 'Show with age', 'Hide']"
            value="Hide"
          />
        </div>
        <button
          sflBtn
          type="button"
        >
          Save
        </button>
      </sfl-card>
      <sfl-card
        *sflFeature="'FF_PROFILE_PAGE'"
        flag="FF_PROFILE_PAGE"
        title="My data"
      >
        <p class="k-small k-muted">
          What is stored: name, account id, linked player, language and theme.
          Your games and statistics belong to the league history.
        </p>
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            type="button"
          >
            Download my data (JSON)
          </button>
        </div>
      </sfl-card>
    </div>
  `,
})
export class ProfilePageComponent {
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
