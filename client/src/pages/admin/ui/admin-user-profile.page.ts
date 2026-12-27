import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import {
  canBeLinked,
  PlayersService,
  adminNicknameUnder,
  withNumber,
  adminNameOf,
} from '@entities/player';
import {
  matchPlayers,
  PlayerClaimsService,
  type ClaimablePlayer,
} from '@entities/player-claim';
import { ROLE_RANK, type RankedRole } from '@sfl/domain';
import { adminUserUpdateInputSchema } from '@sfl/schemas';
import type {
  AccountStateInput,
  AdminUser,
  AdminUserUpdateInput,
  AssignableRole,
  Profile,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { fanGamesText, KIT } from '@shared/ui/kit';
import type { Observable } from 'rxjs';
import { AuditService, type AuditEntry } from '../api/audit.service';
import { UsersAdminService } from '../api/users-admin.service';
import {
  accountRights,
  ROLE_SUMMARY,
  roleLabel,
  STATE_LABEL,
} from '../model/account-rights';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

/**
 * The profile of an account (S10.96): everything about one person in one place.
 * What the signed-in person may change follows the rules of the server
 * (`accountRights`, ADR 0030): the rest is shown read-only with the reason.
 * The own fields and the address are saved with Save; the role and the access
 * are saved at once.
 */
@Component({
  selector: 'sfl-admin-user-profile-page',
  imports: [DateTextPipe, RouterLink, ...KIT],
  providers: [
    UsersAdminService,
    AuditService,
    PlayerClaimsService,
    PlayersService,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .profile-head {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 8px;
    }
    .profile-head h1 {
      margin: 0;
      font: 700 var(--sfl-fs-xl) / 1.2 var(--sfl-font-display);
    }
    .profile-head .k-row {
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 4px;
    }
    .profile-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
      gap: 16px;
      align-items: start;
    }
    .profile-facts {
      margin: 0;
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 16px;
      font-size: var(--sfl-fs-sm);
    }
    .profile-facts dt {
      color: var(--sfl-muted);
    }
    .profile-facts dd {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .profile-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    .profile-neg {
      color: var(--sfl-neg);
      font-weight: 600;
    }
  `,
  template: `
    <div class="k-page k-page--admin">
      <a
        *sflPage="'/admin/users'"
        class="k-small"
        routerLink="/admin/users"
      >
        ← Users and access
      </a>
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (!profile()) {
        @if (!error()) {
          <sfl-state kind="loading" />
        }
      } @else {
        @let p = profile()!;
        <header class="profile-head">
          <sfl-avatar
            [text]="initials()"
            [src]="row()?.picture ?? null"
            [size]="64"
            [deceased]="row()?.state === 'deceased'"
          />
          <div>
            <h1>
              <sfl-person-name
                [name]="p.name ?? ''"
                [nickname]="p.nickname ?? ''"
                [surname]="p.surname ?? ''"
                [text]="fullName()"
              />
            </h1>
            <div class="k-row">
              <sfl-role-badge [roles]="p.roles" />
              @if (p.fanGames) {
                <sfl-fan-mark [text]="fanText(p.fanGames)" />
              }
              @if (closed(); as words) {
                <sfl-badge tone="muted">{{ words }}</sfl-badge>
              }
              @if (row()?.blocked) {
                <sfl-badge tone="neg">Blocked</sfl-badge>
              }
              @if (!row()?.lastSignInAt) {
                <sfl-badge tone="muted">Not signed in yet</sfl-badge>
              }
            </div>
          </div>
        </header>
        @if (rights().readOnly === 'self') {
          <p
            class="k-callout"
            role="note"
          >
            This is you. Your name is yours to change; your address, your role
            and your access are changed by another admin.
          </p>
        } @else if (rights().readOnly === 'above') {
          <p
            class="k-callout"
            role="note"
          >
            {{ fullName() }} is at your level or above: you can only look.
          </p>
        }
        <div class="profile-grid">
          <sfl-card title="Personal">
            <form
              class="k-col"
              (submit)="$event.preventDefault(); save()"
            >
              <div class="k-field">
                <label for="user-name">Name</label>
                <input
                  id="user-name"
                  class="k-input"
                  required
                  [disabled]="!rights().edit"
                  [value]="name()"
                  (input)="name.set($any($event.target).value)"
                />
              </div>
              <div class="k-field">
                <label for="user-surname">Surname</label>
                <input
                  id="user-surname"
                  class="k-input"
                  [disabled]="!rights().edit"
                  [value]="surname()"
                  (input)="surname.set($any($event.target).value)"
                />
                <label class="k-check">
                  <input
                    id="user-surname-hidden"
                    type="checkbox"
                    [disabled]="!rights().edit"
                    [checked]="surnameHidden()"
                    (change)="surnameHidden.set($any($event.target).checked)"
                  />
                  Hide the surname on the site (at the request of the person)
                </label>
              </div>
              <div class="k-field">
                <label for="user-nickname">Nickname</label>
                <input
                  id="user-nickname"
                  class="k-input"
                  [disabled]="!rights().edit"
                  [value]="nickname()"
                  (input)="nickname.set($any($event.target).value)"
                />
                <label class="k-check">
                  <input
                    id="user-nickname-hidden"
                    type="checkbox"
                    [disabled]="!rights().edit"
                    [checked]="nicknameHidden()"
                    (change)="nicknameHidden.set($any($event.target).checked)"
                  />
                  Hide the nickname on the site (at the request of the person)
                </label>
              </div>
              @if (rights().edit) {
                <div class="profile-actions">
                  <button
                    sflBtn
                    type="submit"
                    [disabled]="busy() || !ready()"
                  >
                    Save
                  </button>
                </div>
              }
            </form>
          </sfl-card>

          <sfl-card title="Sign-in">
            <form
              class="k-col"
              (submit)="$event.preventDefault(); save()"
            >
              <div class="k-field">
                <label for="user-email">Google address</label>
                <input
                  id="user-email"
                  class="k-input"
                  type="email"
                  autocomplete="off"
                  [disabled]="!rights().email"
                  [value]="email()"
                  (input)="email.set($any($event.target).value)"
                />
                @if (rights().email) {
                  <span class="k-hint">
                    The person signs in with Google under this address. Empty
                    takes it away; a linked Google account stays linked.
                  </span>
                }
              </div>
              @if (rights().email) {
                <div class="profile-actions">
                  <button
                    sflBtn
                    type="submit"
                    [disabled]="busy() || !ready()"
                  >
                    Save address
                  </button>
                </div>
              }
            </form>
            <dl class="profile-facts">
              <dt>Google</dt>
              <dd>
                @for (i of p.identities; track i.provider) {
                  <div>{{ i.name || '—' }} · {{ i.email || '—' }}</div>
                  <div class="k-muted k-small">
                    @if (i.linkedAt) {
                      linked {{ i.linkedAt | sflDate }}
                    }
                    @if (i.lastSignInAt) {
                      · last sign-in
                      {{ i.lastSignInAt | sflDate: 'time' }}
                    }
                  </div>
                } @empty {
                  <span class="k-muted">Has not signed in yet</span>
                }
              </dd>
            </dl>
            @if (rights().unlink && p.identities.length) {
              <div class="profile-actions">
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  [disabled]="busy()"
                  (click)="unlink()"
                >
                  Unlink Google
                </button>
              </div>
            }
          </sfl-card>

          <sfl-card title="Role and access">
            <div class="k-field">
              <label for="user-role">Role</label>
              <select
                id="user-role"
                class="k-select"
                [disabled]="!rights().roles.length || busy()"
                (change)="setRole($any($event.target))"
              >
                @for (r of roleChoices(); track r) {
                  <option
                    [value]="r"
                    [selected]="r === role()"
                  >
                    {{ r === 'NONE' ? 'No role' : label(r) }}
                  </option>
                }
              </select>
              <span class="k-hint">{{ summary[role()] }}</span>
            </div>
            <dl class="profile-facts">
              <dt>Access</dt>
              <dd>
                @if (row()?.blocked; as b) {
                  <span class="profile-neg">Blocked: {{ b.reason }}</span>
                  <span class="k-muted k-small">
                    · {{ b.at | sflDate: 'time' }}
                  </span>
                } @else if (closed()) {
                  Cannot sign in
                } @else {
                  Can sign in
                }
              </dd>
              @if (closed(); as words) {
                <dt>State</dt>
                <dd>
                  {{ words }}
                  <span class="k-muted k-small">
                    · {{ row()?.stateAt | sflDate }}
                  </span>
                </dd>
              }
            </dl>
            @if (rights().block) {
              <div class="profile-actions">
                @if (row()?.blocked) {
                  <button
                    sflBtn
                    variant="ghost"
                    type="button"
                    [disabled]="busy()"
                    (click)="unblock()"
                  >
                    Unblock
                  </button>
                } @else {
                  <button
                    sflBtn
                    variant="danger"
                    type="button"
                    [disabled]="busy()"
                    (click)="block()"
                  >
                    Block
                  </button>
                }
              </div>
            }
            @if (rights().state && row()) {
              <div class="profile-actions">
                @if (closed()) {
                  <button
                    sflBtn
                    variant="ghost"
                    type="button"
                    [disabled]="busy()"
                    (click)="setState('active')"
                  >
                    Bring back
                  </button>
                } @else {
                  <button
                    sflBtn
                    variant="ghost"
                    type="button"
                    [disabled]="busy()"
                    (click)="setState('archived')"
                  >
                    Archive
                  </button>
                  <button
                    *sflFeature="'FF_PUBLIC_MEMORIAL_RIBBON'"
                    sflBtn
                    variant="ghost"
                    type="button"
                    [disabled]="busy()"
                    (click)="setState('deceased')"
                  >
                    Passed away
                  </button>
                }
              </div>
              <p class="k-hint">
                Nobody is deleted: the person stays in the games and the
                statistics.
              </p>
            }
          </sfl-card>

          <sfl-card title="Player">
            @if (p.player; as pl) {
              <a [routerLink]="['/players', pl.id] | sflPage">
                <sfl-person-name
                  [of]="pl.id"
                  [text]="adminNameOf(pl)"
                />
              </a>
              &ngsp;
              @if (pl.number !== null) {
                <span class="k-muted">· № {{ pl.number }}</span>
              }
            } @else {
              <span class="k-muted">Not linked to a player</span>
              @if (canLink) {
                <div class="k-field">
                  <label for="link-search">
                    Link to a player: name, nickname or number
                  </label>
                  <input
                    id="link-search"
                    class="k-input"
                    autocomplete="off"
                    [value]="linkQuery()"
                    (input)="linkQuery.set($any($event.target).value)"
                  />
                </div>
                @for (pl of linkFound(); track pl.id) {
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    [disabled]="busy()"
                    (click)="linkTo(pl)"
                  >
                    Link to&ngsp;
                    <sfl-person-name
                      [of]="pl.id"
                      [text]="withNumber(pl)"
                    />
                  </button>
                }
                <p class="k-hint">
                  The same as an approved "This is me": this account joins the
                  account of the player, which stays.
                </p>
              }
            }
          </sfl-card>

          @if (isAdmin()) {
            <sfl-card title="History">
              @if (!history().length) {
                <sfl-state
                  kind="empty"
                  text="No actions of this person in the log."
                />
              } @else {
                <table class="k-table">
                  <caption class="k-visually-hidden">
                    What this person did
                  </caption>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Action</th>
                      <th>Answer</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (e of history(); track e.id) {
                      <tr>
                        <td class="k-small">
                          {{ e.at | sflDate: 'time' }}
                        </td>
                        <td class="k-small">{{ e.method }} {{ e.route }}</td>
                        <td class="k-small">{{ e.status }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              }
            </sfl-card>
          }
        </div>
      }
    </div>
  `,
})
export class AdminUserProfilePageComponent {
  protected readonly adminNameOf = adminNameOf;
  protected readonly fanText = fanGamesText;
  protected readonly withNumber = withNumber;
  /** The route parameter `:id`. */
  readonly id = input.required<string>();

  private readonly users = inject(UsersAdminService);
  private readonly audit = inject(AuditService);
  private readonly dialog = inject(MatDialog);
  private readonly auth = inject(AuthService);
  /** The History reads the log: open to those `audit.read` is open to (S8.28). */
  protected readonly isAdmin = computed(() => this.auth.can('audit.read'));

  protected readonly profile = signal<Profile | null>(null);
  protected readonly row = signal<AdminUser | null>(null);
  protected readonly history = signal<AuditEntry[]>([]);
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected readonly name = signal('');
  protected readonly surname = signal('');
  protected readonly surnameHidden = signal(false);
  protected readonly nickname = signal('');
  protected readonly nicknameHidden = signal(false);
  protected readonly email = signal('');

  protected readonly label = roleLabel;
  protected readonly summary = ROLE_SUMMARY;

  protected readonly rights = computed(() =>
    accountRights({
      actor: this.auth.user()?.roles ?? [],
      target: this.profile()?.roles ?? [],
      self: this.id() === this.auth.user()?.id,
      can: key => this.auth.can(key),
    }),
  );

  /** The highest role of the person: one person has one level. */
  protected readonly role = computed((): AssignableRole | 'NONE' => {
    const ranked = (this.profile()?.roles ?? []).filter(
      (r): r is RankedRole => r in ROLE_RANK,
    );
    return ranked.sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a])[0] ?? 'NONE';
  });

  /** The current role stays in the list even when it cannot be given. */
  protected readonly roleChoices = computed(() => {
    const given = this.rights().roles as string[];
    const all = [...new Set([this.role(), ...given])] as (
      AssignableRole | 'NONE'
    )[];
    const sorted = all
      .filter(r => r !== 'NONE')
      .sort((a, b) => ROLE_RANK[b as RankedRole] - ROLE_RANK[a as RankedRole]);
    return given.length || this.role() === 'NONE'
      ? [...sorted, 'NONE' as const]
      : sorted;
  });

  protected readonly fullName = computed(() => {
    const p = this.profile();
    return [p?.name, p?.surname].filter(Boolean).join(' ') || '—';
  });

  protected readonly initials = computed(
    () =>
      [this.profile()?.name, this.profile()?.surname]
        .filter(Boolean)
        .map(part => part![0])
        .join('')
        .toUpperCase() || '?',
  );

  private readonly claims = inject(PlayerClaimsService);
  private readonly playersApi = inject(PlayersService);
  private readonly router = inject(Router);

  /** Link without a claim (S10.91): the same right as answering claims. */
  protected readonly canLink = this.auth.can('claims.answer');
  protected readonly linkQuery = signal('');
  private readonly allPlayers = signal<ClaimablePlayer[]>([]);
  protected readonly linkFound = computed(() =>
    matchPlayers(this.allPlayers(), this.linkQuery(), 5),
  );

  protected linkTo(player: ClaimablePlayer) {
    this.busy.set(true);
    this.claims
      .link(this.id(), player.id)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        // This account is merged away: the account of the player stays
        void this.router.navigate(['/admin/users', result.value.userId]);
      });
  }

  constructor() {
    if (this.canLink) {
      this.playersApi
        .find()
        .pipe(toResult())
        .subscribe(result => {
          if (result.ok)
            this.allPlayers.set(
              result.value.filter(canBeLinked).map(p => ({
                id: p.id,
                displayName: adminNameOf(p),
                nickname: adminNicknameUnder(p),
                number: p.number ?? null,
              })),
            );
        });
    }
    effect(() => {
      const id = this.id();
      untracked(() => this.load(id));
    });
  }

  private load(id: string) {
    this.error.set('');
    this.users
      .card(id)
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(result.value);
      });
    this.users
      .list()
      .pipe(toResult())
      .subscribe(result => {
        if (result.ok)
          this.row.set(result.value.find(u => u.id === id) ?? null);
      });
    if (this.isAdmin()) {
      this.audit
        .ofUser(id)
        .pipe(toResult())
        .subscribe(result => {
          if (result.ok) this.history.set(result.value);
        });
    }
  }

  private show(profile: Profile) {
    this.profile.set(profile);
    this.name.set(profile.name ?? '');
    this.surname.set(profile.surname ?? '');
    this.surnameHidden.set(!!profile.surnameHidden);
    this.nickname.set(profile.nickname ?? '');
    this.nicknameHidden.set(!!profile.nicknameHidden);
    this.email.set(profile.email ?? '');
  }

  /** Save opens once the fields are right for the server: the name, the nickname, the address. */
  protected readonly ready = computed(
    () =>
      adminUserUpdateInputSchema.safeParse({
        name: this.name(),
        surname: this.surname(),
        nickname: this.nickname().trim() || null,
        email: this.email().trim() || null,
      }).success,
  );

  protected save() {
    const parsed = adminUserUpdateInputSchema.safeParse({
      name: this.name(),
      surname: this.surname(),
      surnameHidden: this.surnameHidden(),
      nicknameHidden: this.nicknameHidden(),
      nickname: this.nickname().trim() || null,
      email: this.email().trim() || null,
    });
    if (!parsed.success) {
      return this.error.set(
        parsed.error.issues[0]?.message ?? 'Check the form',
      );
    }
    this.busy.set(true);
    this.error.set('');
    this.users
      .update(this.id(), parsed.data as AdminUserUpdateInput)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.show(result.value);
      });
  }

  /** Saved at once; on a refusal the choice goes back to what the server keeps. */
  protected setRole(select: HTMLSelectElement) {
    const choice = select.value as AssignableRole | 'NONE';
    this.apply(
      this.users.setRole(this.id(), choice === 'NONE' ? null : choice),
      row => {
        this.row.set(row);
        this.profile.update(p => (p ? { ...p, roles: row.roles } : p));
      },
      () => (select.value = this.role()),
    );
  }

  protected block() {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Block ${this.fullName()}?`,
          text: 'The person is signed out at once and cannot sign in or change anything until unblocked.',
          confirmLabel: 'Block',
          reason: { label: 'Reason (seen by the staff)' },
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((reason: string | false | undefined) => {
        if (typeof reason !== 'string' || !reason) return;
        this.apply(this.users.block(this.id(), reason), row =>
          this.row.set(row),
        );
      });
  }

  /** The archive and "passed away" in words, empty for an open account (S8.32). */
  protected readonly closed = computed(
    () => STATE_LABEL[this.row()?.state ?? 'active'],
  );

  /** Instead of deletion (S8.32): asked first, as the person is signed out at once. */
  protected setState(state: AccountStateInput['state']) {
    const send = () =>
      this.apply(this.users.setState(this.id(), state), row =>
        this.row.set(row),
      );
    if (state === 'active') return send();
    const archive = state === 'archived';
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: archive
            ? `Archive ${this.fullName()}?`
            : `Mark ${this.fullName()} as passed away?`,
          text: archive
            ? 'The person cannot sign in and is not offered in the lists of choice. The games and the statistics stay.'
            : 'A black ribbon stands next to the name for everybody, and the account cannot be signed in to. The games and the statistics stay.',
          confirmLabel: archive ? 'Archive' : 'Passed away',
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (confirmed) send();
      });
  }

  protected unblock() {
    this.apply(this.users.unblock(this.id()), row => this.row.set(row));
  }

  /** A wrong address or a lost Google account (S8.19): the next sign-in links a new one. */
  protected unlink() {
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Unlink the Google account of ${this.fullName()}?`,
          text: 'The person is signed out. The next sign-in with Google under the address links the account again.',
          confirmLabel: 'Unlink',
        } satisfies ConfirmDialogData,
      })
      .afterClosed()
      .subscribe((confirmed: boolean) => {
        if (!confirmed) return;
        this.apply(this.users.detachGoogle(this.id()), () =>
          this.load(this.id()),
        );
      });
  }

  private apply<T>(
    request: Observable<T>,
    done: (value: T) => void,
    failed?: () => void,
  ) {
    this.busy.set(true);
    this.error.set('');
    request.pipe(toResult()).subscribe(result => {
      this.busy.set(false);
      if (!result.ok) {
        failed?.();
        return this.error.set(apiErrorMessage(result.error));
      }
      done(result.value);
    });
  }
}
