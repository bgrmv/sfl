import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  canBeLinked,
  PlayersService,
  nicknameUnder,
  withNumber,
} from '@entities/player';
import {
  matchPlayers,
  PlayerClaimsService,
  type ClaimablePlayer,
} from '@entities/player-claim';
import type { PlayerClaim } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { PROFILE_TEXTS } from '../i18n';

/**
 * "This is me" in the profile (S10.91, ADR 0027): a person without a player
 * finds the own player by name, nickname or number and asks the staff to link it;
 * a claim that waits can be cancelled, a refusal shows its reason.
 */
@Component({
  selector: 'sfl-claim-player',
  imports: [...KIT],
  providers: [PlayerClaimsService, PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loading()) {
      <sfl-state kind="loading" />
    } @else if (claim()?.status === 'pending') {
      <p role="status">
        {{ t().waiting.before }}
        <b>
          <sfl-person-name
            [of]="claim()!.player.id"
            [text]="label(claim()!.player)"
          />
        </b>
        {{ t().waiting.after }}
      </p>
      <button
        sflBtn
        variant="ghost"
        type="button"
        [disabled]="busy()"
        (click)="cancel()"
      >
        {{ t().cancel }}
      </button>
    } @else if (claim()?.status === 'approved') {
      <p role="status">
        <sfl-people-text
          [text]="t().approved(label(claim()!.player))"
          [people]="[{ id: claim()!.player.id, name: label(claim()!.player) }]"
        />
      </p>
    } @else {
      @if (claim()?.status === 'rejected') {
        <p
          class="k-callout"
          role="status"
        >
          <sfl-people-text
            [text]="t().rejected(label(claim()!.player), claim()!.reason ?? '')"
            [people]="[
              { id: claim()!.player.id, name: label(claim()!.player) },
            ]"
          />
        </p>
      }
      <p class="k-muted">
        {{ t().none }}
      </p>
      <form
        class="k-col"
        (submit)="$event.preventDefault(); send()"
      >
        <div class="k-field">
          <label for="claim-search">
            {{ t().search }}
          </label>
          <input
            id="claim-search"
            class="k-input"
            autocomplete="off"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        </div>
        @if (found().length) {
          <sfl-segmented
            [label]="t().found"
            [options]="names()"
            [people]="people()"
            [value]="chosenName()"
            (changed)="choose($event)"
          />
        } @else if (query().trim()) {
          <p class="k-hint">{{ t().nobody }}</p>
        }
        <div class="k-field">
          <label for="claim-message">{{ t().message }}</label>
          <textarea
            id="claim-message"
            class="k-textarea"
            maxlength="500"
            [value]="message()"
            (input)="message.set($any($event.target).value)"
          ></textarea>
        </div>
        @if (error(); as e) {
          <p
            class="k-hint"
            role="alert"
          >
            {{ e }}
          </p>
        }
        <button
          sflBtn
          type="submit"
          [disabled]="!chosen() || busy()"
        >
          {{ t().send }}
        </button>
      </form>
    }
  `,
})
export class ClaimPlayerComponent {
  private readonly claims = inject(PlayerClaimsService);
  private readonly playersApi = inject(PlayersService);

  protected readonly t = computed(() => PROFILE_TEXTS().claim);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly claim = signal<PlayerClaim | null>(null);
  private readonly players = signal<ClaimablePlayer[]>([]);
  protected readonly query = signal('');
  protected readonly message = signal('');
  protected readonly chosen = signal<ClaimablePlayer | null>(null);
  protected readonly found = computed(() =>
    matchPlayers(this.players(), this.query()),
  );
  protected readonly names = computed(() =>
    this.found().map(p => this.label(p)),
  );
  protected readonly people = computed(() =>
    Object.fromEntries(this.found().map(p => [this.label(p), p.id])),
  );
  protected readonly chosenName = computed(() => {
    const player = this.chosen();
    return player ? this.label(player) : '';
  });

  constructor() {
    this.claims
      .mine()
      .pipe(toResult())
      .subscribe(result => {
        this.loading.set(false);
        result.match({
          ok: claim => this.claim.set(claim),
          err: e => this.error.set(apiErrorMessage(e)),
        });
      });
    this.playersApi
      .find()
      .pipe(toResult())
      .subscribe(result =>
        result.match({
          ok: list =>
            this.players.set(
              list.filter(canBeLinked).map(p => ({
                id: p.id,
                displayName: p.displayName,
                nickname: nicknameUnder(p),
                number: p.number ?? null,
              })),
            ),
          err: () => undefined,
        }),
      );
  }

  protected readonly label = withNumber;

  protected choose(name: string) {
    this.chosen.set(this.found().find(p => this.label(p) === name) ?? null);
  }

  protected send() {
    const player = this.chosen();
    if (!player || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const message = this.message().trim();
    this.claims
      .create({ playerId: player.id, ...(message ? { message } : {}) })
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        result.match({
          ok: claim => this.claim.set(claim),
          err: e => this.error.set(apiErrorMessage(e)),
        });
      });
  }

  protected cancel() {
    const claim = this.claim();
    if (!claim) return;
    this.busy.set(true);
    this.claims
      .cancel(claim.id)
      .pipe(toResult())
      .subscribe(result => {
        this.busy.set(false);
        result.match({
          ok: cancelled => this.claim.set(cancelled),
          err: e => this.error.set(apiErrorMessage(e)),
        });
      });
  }
}
