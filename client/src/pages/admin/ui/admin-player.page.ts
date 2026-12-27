import type { Observable } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import {
  PlayerChipComponent,
  isArchived,
  isDeceased,
  personParts,
  PlayersService,
  type IPlayerDTO,
  lettersOf,
  pictureOf,
  adminNameOf,
} from '@entities/player';
import { SeasonStore } from '@entities/game';
import { TOURNAMENT_MAX_CAPTAINS } from '@sfl/domain';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import {
  ConfirmDialogComponent,
  type ConfirmDialogData,
} from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { injectNotifier } from '@shared/store/inject-notifier';
import { AvatarEditorComponent, type NewAvatar } from '@features/avatar-edit';
import { TagEditorComponent } from './tag-editor.component';
import { FeatureService, KIT } from '@shared/ui/kit';
import {
  patchBodyOf,
  profileOf,
  type PlayerProfileFields,
} from '../model/player-profile';
import { accountOf, type PlayerAccount } from '../model/player-list';
import { PlayerProfileFormComponent } from './player-profile-form';

const ACCOUNT_WORDS: Record<PlayerAccount, string> = {
  Google: 'Signed in with Google',
  'Not signed in yet': 'not signed in yet',
  None: 'none',
};

/**
 * The card of a player for the staff (S10.106): his profile saved with Save, and the
 * actions that were buttons of the table (anonymize, delete), each with a confirmation.
 */
@Component({
  selector: 'sfl-admin-player-page',
  imports: [
    PlayerChipComponent,
    PlayerProfileFormComponent,
    AvatarEditorComponent,
    TagEditorComponent,
    RouterLink,
    ...KIT,
  ],
  providers: [PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pc-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .pc-person {
      margin: 4px 0 0;
      color: var(--sfl-muted);
    }
    .pc-danger {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .pc-danger p {
      margin: 0;
    }
    .pc-entry {
      display: flex;
      align-items: center;
      gap: 8px;
    }
  `,
  template: `
    <div class="k-page k-page--admin">
      <a
        *sflPage="'/admin/players'"
        class="k-small"
        routerLink="/admin/players"
      >
        ← Players
      </a>
      @if (error()) {
        <p
          class="k-callout"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (!player()) {
        @if (!error()) {
          <sfl-state kind="loading" />
        }
      } @else {
        @let p = player()!;
        <header class="pc-head">
          <div>
            <h1 class="k-visually-hidden">{{ adminNameOf(p) }}</h1>
            <sfl-player-chip
              [person]="p.id"
              [name]="adminNameOf(p)"
              [deceased]="isDeceased(p)"
              [src]="pictureOf(p)"
              [letters]="lettersOf(p)"
              [number]="p.number ?? null"
              [size]="48"
              [bold]="true"
            />
            @if (who().nickname; as nickname) {
              <p class="pc-person">
                <sfl-person-name
                  [name]="who().name"
                  [nickname]="who().nickname"
                  [surname]="who().surname"
                  [text]="nickname"
                />
              </p>
            }
            <p
              class="pc-person k-small"
              data-account
            >
              Account: {{ accountWords() }}
              @if (canOpenAccounts && accountId(); as account) {
                ·
                <a [routerLink]="['/admin/users', account] | sflPage">Open</a>
              }
            </p>
          </div>
          <a
            *sflPage="['/players', p.id]"
            sflBtn
            variant="ghost"
            [routerLink]="['/players', p.id]"
          >
            Public page
          </a>
        </header>

        <sfl-player-profile-form
          [value]="fields()"
          [busy]="busy()"
          (saved)="save($event)"
        />

        @if (canEnter()) {
          <sfl-card title="Captains tournament">
            <label class="pc-entry">
              <input
                type="checkbox"
                data-tournament
                [checked]="plays()"
                [disabled]="entering() || plays() === null"
                (change)="setTournament($any($event.target))"
              />
              Plays the captains tournament {{ seasonName() }}
            </label>
            <p class="k-small k-muted">
              {{ entrants() ?? '…' }} of {{ maxCaptains }} entrants. The
              entrants make the table and the play-off; one can join later only
              while the pairs left fit the games left.
            </p>
          </sfl-card>
        }

        <sfl-card
          *sflFeature="'FF_PUBLIC_AVATAR_EDIT'"
          title="Photo"
        >
          <sfl-avatar-editor
            [text]="lettersOf(p)"
            [current]="p.photo ?? null"
            [removable]="!!p.photo"
            [busy]="savingPhoto()"
            (saved)="setPhoto(p.id, $event)"
            (removed)="removePhoto(p.id)"
          />
          @if (hasOwnPhoto()) {
            <p class="k-hint">
              The person has an own photo in the profile: it is shown instead of
              this one.
            </p>
          }
        </sfl-card>

        @if (canTag()) {
          <sfl-card title="Tags">
            <sfl-tag-editor
              kind="players"
              [recordId]="p.id"
              [tagIds]="p.tagIds ?? []"
            />
          </sfl-card>
        }

        @if (canDelete()) {
          <sfl-card title="Remove">
            <div class="pc-danger">
              <p class="k-small">
                A player is never deleted: the results of the games he played
                and the statistics of the league count him.
              </p>
              <p class="k-small k-muted">
                Archive: the person leaves the lists of choice and cannot sign
                in, the games and the numbers stay; an admin can bring him back.
                Anonymize: the name, the picture and the address are erased,
                this cannot be undone.
              </p>
              @if (closed(); as words) {
                <p class="k-small">
                  {{ words }}.
                  @if (accountId(); as account) {
                    <a [routerLink]="['/admin/users', account] | sflPage">
                      Change it in the account
                    </a>
                  }
                </p>
              }
              <div class="k-row">
                <button
                  sflBtn
                  variant="ghost"
                  type="button"
                  [disabled]="busy()"
                  (click)="anonymize()"
                >
                  Anonymize
                </button>
                @if (!closed()) {
                  <button
                    sflBtn
                    variant="danger"
                    type="button"
                    [disabled]="busy()"
                    (click)="archive()"
                  >
                    Archive
                  </button>
                }
              </div>
            </div>
          </sfl-card>
        }
      }
    </div>
  `,
})
export class AdminPlayerPageComponent {
  protected readonly adminNameOf = adminNameOf;
  private readonly players = inject(PlayersService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notify = injectNotifier();
  private readonly auth = inject(AuthService);
  readonly id = input('');

  protected readonly player = signal<IPlayerDTO | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly canDelete = computed(() =>
    this.auth.can('players.delete'),
  );
  /** The state of the account in words, empty for an open one (S8.32). */
  protected readonly closed = computed(() => {
    const p = this.player();
    if (!p) return '';
    if (isDeceased(p)) return 'Passed away';
    return isArchived(p) ? 'In the archive' : '';
  });
  /** Whether the person can sign in; the address stays in Users and access (S10.184). */
  protected readonly accountWords = computed(
    () => ACCOUNT_WORDS[accountOf(this.player() ?? {})],
  );
  protected readonly canOpenAccounts = inject(AuthService).can('users.roles');
  protected readonly accountId = computed(() => {
    const user = this.player()?.user;
    return typeof user === 'object' ? (user?.id ?? null) : null;
  });
  // ---- the photo an admin sets (S15.4)
  protected readonly pictureOf = pictureOf;
  protected readonly isDeceased = isDeceased;
  protected readonly lettersOf = lettersOf;
  protected readonly savingPhoto = signal(false);
  private readonly photoEditor = viewChild(AvatarEditorComponent);
  protected readonly hasOwnPhoto = computed(() => {
    const user = this.player()?.user;
    return typeof user === 'object' && !!user?.avatar;
  });

  protected setPhoto(id: string, { file, crop }: NewAvatar) {
    this.photoSaved(this.players.setPhoto(id, file, crop), 'Photo saved');
  }

  protected removePhoto(id: string) {
    this.photoSaved(this.players.removePhoto(id), 'Photo removed');
  }

  private photoSaved(
    answer: Observable<{ photo: string | null }>,
    message: string,
  ) {
    this.savingPhoto.set(true);
    answer.pipe(toResult()).subscribe(result => {
      this.savingPhoto.set(false);
      if (!result.ok) return this.notify.fail(apiErrorMessage(result.error));
      const photo = result.value.photo ?? undefined;
      this.player.update(p => (p ? { ...p, photo } : p));
      this.photoEditor()?.reset();
      this.notify.success(message);
    });
  }

  protected readonly canTag = computed(
    () => this.tagsOn() && this.auth.can('tags.manage'),
  );
  private readonly features = inject(FeatureService);
  private readonly tagsOn = computed(() =>
    this.features.isOn('FF_ADMIN_PAGE_TAGS'),
  );
  // ---- the captains tournament of the working season (S10.138): saved at once
  private readonly working = inject(SeasonStore);
  protected readonly maxCaptains = TOURNAMENT_MAX_CAPTAINS;
  protected readonly canEnter = computed(() =>
    this.auth.can('tournament.entrants'),
  );
  protected readonly seasonName = computed(() => this.working.label());
  /** null until the entrants of the season are read. */
  protected readonly plays = signal<boolean | null>(null);
  protected readonly entrants = signal<number | null>(null);
  protected readonly entering = signal(false);
  private showEntrants(id: string, list: { playerIds: string[] }) {
    this.plays.set(list.playerIds.includes(id));
    this.entrants.set(list.playerIds.length);
  }
  protected setTournament(box: HTMLInputElement) {
    const p = this.player();
    const plays = box.checked;
    if (!p) return;
    this.entering.set(true);
    this.players
      .setTournament(p.id, this.working.season(), plays)
      .pipe(toResult())
      .subscribe(result => {
        this.entering.set(false);
        if (!result.ok) {
          // the box goes back to what is stored
          box.checked = !plays;
          return this.notify.fail(apiErrorMessage(result.error));
        }
        this.showEntrants(p.id, result.value);
      });
  }

  protected readonly fields = computed(() => {
    const p = this.player();
    return p ? profileOf(p) : profileOf({});
  });
  /** The person part by part: the nickname is of the person (S10.155). */
  protected readonly who = computed(() => personParts(this.player() ?? {}));
  protected readonly person = computed(() => {
    const f = this.fields();
    return [f.name, f.surname].filter(Boolean).join(' ');
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) this.load(id);
    });
    effect(onCleanup => {
      const id = this.id();
      const season = this.working.season();
      if (!id || !this.canEnter()) return;
      const sub = this.players
        .tournamentEntrants(season)
        .pipe(toResult())
        .subscribe(result => {
          if (result.ok) this.showEntrants(id, result.value);
        });
      onCleanup(() => sub.unsubscribe());
    });
  }

  private load(id: string) {
    this.players
      .findOne(id)
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.player.set(result.value);
      });
  }

  protected save(fields: PlayerProfileFields) {
    const p = this.player();
    if (!p) return;
    this.busy.set(true);
    this.error.set('');
    this.players
      .patch(p.id, patchBodyOf(fields) as unknown as Partial<IPlayerDTO>)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.notify.success('Saved');
        // The answer of PATCH has no birth date: the card is read again
        this.load(p.id);
      });
  }

  private confirm(data: ConfirmDialogData, then: () => void) {
    this.dialog
      .open(ConfirmDialogComponent, { data })
      .afterClosed()
      .subscribe((yes: boolean) => yes && then());
  }

  /** The person leaves, the games stay (S8.4, docs/privacy.md). */
  protected anonymize() {
    const p = this.player();
    if (!p) return;
    this.confirm(
      {
        title: `Anonymize ${adminNameOf(p)}?`,
        text: 'The nickname, name, surname, picture, age and email are erased and the person cannot sign in any more. The games and the numbers stay. This cannot be undone.',
        confirmLabel: 'Anonymize',
      },
      () => this.act(this.players.anonymize(p.id), () => this.load(p.id)),
    );
  }

  /** Instead of deletion (S8.32): the player stays in the games. */
  protected archive() {
    const p = this.player();
    if (!p) return;
    this.confirm(
      {
        title: `Archive ${adminNameOf(p)}?`,
        text: 'The person cannot sign in and is not offered in the lists of choice. The games and the numbers stay. An admin can bring the person back.',
        confirmLabel: 'Archive',
      },
      () =>
        this.act(this.players.delete(p.id), () =>
          this.router.navigate(['/admin/players']),
        ),
    );
  }

  private act(request: ReturnType<PlayersService['delete']>, then: () => void) {
    this.busy.set(true);
    this.error.set('');
    request.pipe(toResult()).subscribe(result => {
      this.busy.set(false);
      if (!result.ok) return this.error.set(apiErrorMessage(result.error));
      then();
    });
  }
}
