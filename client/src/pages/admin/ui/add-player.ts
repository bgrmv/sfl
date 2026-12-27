import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { similarPeople } from '@sfl/domain';
import {
  PlayerChipComponent,
  PlayersService,
  type IPlayerDTO,
} from '@entities/player';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { AuthService } from '@shared/auth/auth.service';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT } from '@shared/ui/kit';
import { UsersAdminService } from '../api/users-admin.service';
import { knownPeople, type LeaguePerson } from '../model/known-people';
import {
  createBodyOf,
  EMPTY_PROFILE,
  type PlayerProfileFields,
} from '../model/player-profile';
import { PlayerProfileFormComponent } from './player-profile-form';

export interface AddedPlayer {
  id: string;
  /** What to look for him by: the nickname, without one the name and the surname (S10.218). */
  called: string;
}

/**
 * Adding a player (S10.46), for the page and for the window of the wizard: the form, and the
 * people of the league who look like the one being typed. The check only asks; the server
 * refuses a nickname that is taken.
 */
@Component({
  selector: 'sfl-add-player',
  imports: [
    PlayerProfileFormComponent,
    PlayerChipComponent,
    RouterLink,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .ad-same {
      margin-top: var(--sfl-gap-lg);
      padding: var(--sfl-gap);
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .ad-same h2 {
      margin: 0 0 4px;
      font-size: var(--sfl-fs-h3);
    }
    .ad-same ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .ad-same li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px var(--sfl-gap);
      padding: 8px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .ad-who {
      flex: 1 1 200px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .ad-acts {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
  template: `
    @if (error()) {
      <p
        class="k-callout"
        role="alert"
      >
        {{ error() }}
      </p>
    }
    <sfl-player-profile-form
      [submitLabel]="similar().length ? 'Add anyway' : 'Add player'"
      [againLabel]="more() ? 'Add and add another' : ''"
      [quick]="quick()"
      [value]="start()"
      [busy]="busy()"
      (edited)="typed.set($event)"
      (saved)="create($event, false)"
      (savedForMore)="create($event, true)"
    >
      <div pf-before-actions>
        <p
          class="k-visually-hidden"
          role="status"
        >
          {{ summary() }}
        </p>
        @if (listFailed()) {
          <p class="k-hint">
            The players of the league were not loaded: check by yourself that he
            is not there yet.
          </p>
        }
        @if (similar().length) {
          <section
            class="ad-same"
            aria-labelledby="ad-same-h"
          >
            <h2 id="ad-same-h">Already in the league?</h2>
            <ul>
              @for (p of similar(); track p.id) {
                <li [attr.data-similar]="p.id">
                  <div class="ad-who">
                    <sfl-player-chip
                      [name]="p.shown"
                      [src]="p.picture"
                      [letters]="p.letters"
                      [number]="p.number"
                      [deceased]="p.deceased"
                      [size]="28"
                      [bold]="true"
                    />
                    <div class="k-small k-muted">
                      @if (p.nickname && p.nickname !== p.shown) {
                        <sfl-person-name
                          [name]="p.name"
                          [nickname]="p.nickname"
                          [surname]="p.surname"
                          [text]="p.nickname"
                        />
                        ·
                      }
                      {{ p.reason }}
                      @if (p.archived) {
                        · in the archive
                      }
                    </div>
                  </div>
                  <div class="ad-acts">
                    <a
                      sflBtn
                      size="sm"
                      variant="ghost"
                      target="_blank"
                      [routerLink]="['/admin/players', p.id] | sflPage"
                      [attr.aria-label]="'Open ' + p.shown + ' in a new tab'"
                    >
                      Open
                    </a>
                    @if (p.archived && p.accountId && canRestore()) {
                      <button
                        sflBtn
                        size="sm"
                        variant="secondary"
                        type="button"
                        [disabled]="busy()"
                        [attr.aria-label]="
                          'Restore ' + p.shown + ' from the archive'
                        "
                        (click)="restore(p)"
                      >
                        Restore
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
          </section>
        }
      </div>
      <ng-content />
    </sfl-player-profile-form>
  `,
})
export class AddPlayerComponent {
  private readonly players = inject(PlayersService);
  private readonly users = inject(UsersAdminService);
  private readonly auth = inject(AuthService);
  private readonly notify = injectNotifier();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly quick = input(false);
  /** The nickname known already: the search of the draft. */
  readonly nickname = input('');
  /** Offers to add one more after this one. */
  readonly more = input(false);
  readonly added = output<AddedPlayer>();
  readonly restored = output<AddedPlayer>();

  protected readonly start = signal(EMPTY_PROFILE);
  protected readonly typed = signal(EMPTY_PROFILE);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly listFailed = signal(false);
  private readonly league = signal<LeaguePerson[]>([]);
  protected readonly similar = computed(() =>
    similarPeople(this.typed(), this.league()),
  );
  protected readonly summary = computed(() => {
    const names = this.similar().map(p => p.shown);
    return names.length ? `Already in the league? ${names.join(', ')}` : '';
  });
  protected readonly canRestore = computed(() => this.auth.can('users.state'));

  constructor() {
    effect(() => {
      const nickname = this.nickname();
      if (nickname) this.start.set({ ...EMPTY_PROFILE, nickname });
    });
    this.players
      .find()
      .pipe(toResult(), takeUntilDestroyed())
      .subscribe(result => {
        if (result.ok) this.league.set(knownPeople(result.value));
        else this.listFailed.set(true);
      });
  }

  protected create(fields: PlayerProfileFields, more: boolean) {
    this.busy.set(true);
    this.error.set('');
    this.players
      .create(createBodyOf(fields) as unknown as IPlayerDTO)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        const called =
          fields.nickname.trim() ||
          `${fields.name.trim()} ${fields.surname.trim()}`;
        const player = result.value[0];
        if (!more) return this.added.emit({ id: player?.id ?? '', called });
        this.notify.success(`${called} is in the league`);
        if (player)
          this.league.update(list => [...list, ...knownPeople([player])]);
        // A new object: the form starts again even when it was empty before
        this.start.set({ ...EMPTY_PROFILE });
        this.host.nativeElement
          .querySelector<HTMLInputElement>('#pf-nickname')
          ?.focus();
      });
  }

  /** The same person comes back instead of a second one (S8.32). */
  protected restore(p: LeaguePerson) {
    if (!p.accountId) return;
    this.busy.set(true);
    this.error.set('');
    this.users
      .setState(p.accountId, 'active')
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        if (!result.ok) return this.error.set(apiErrorMessage(result.error));
        this.league.update(list =>
          list.map(x => (x.id === p.id ? { ...x, archived: false } : x)),
        );
        this.notify.success(`${p.shown} is back from the archive`);
        this.restored.emit({ id: p.id, called: p.nickname || p.shown });
      });
  }
}
