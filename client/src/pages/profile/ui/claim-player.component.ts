import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { canBeLinked, PlayersService } from '@entities/player';
import {
  matchPlayers,
  PlayerClaimsService,
  type ClaimablePlayer,
} from '@entities/player-claim';
import type { PlayerClaim } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';

/**
 * "This is me" in the profile (S10.91, ADR 0027): a person without a player
 * finds the own player by nickname or number and asks the staff to link it;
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
        Your claim for
        <b>{{ label(claim()!.player) }}</b>
        waits for the staff.
      </p>
      <button
        sflBtn
        variant="ghost"
        type="button"
        [disabled]="busy()"
        (click)="cancel()"
      >
        Cancel claim
      </button>
    } @else if (claim()?.status === 'approved') {
      <p role="status">
        You are linked to {{ label(claim()!.player) }}. Sign in again to see it.
      </p>
    } @else {
      @if (claim()?.status === 'rejected') {
        <p
          class="k-callout"
          role="status"
        >
          Your claim for {{ label(claim()!.player) }} was turned down:
          {{ claim()!.reason }}
        </p>
      }
      <p class="k-muted">
        Not linked to a player. If you play in the league, find your player and
        say "This is me"; the staff checks and links your account.
      </p>
      <form
        class="k-col"
        (submit)="$event.preventDefault(); send()"
      >
        <div class="k-field">
          <label for="claim-search">
            Your player: nickname or shirt number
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
          <div
            class="k-row"
            role="radiogroup"
            aria-label="Players found"
          >
            @for (p of found(); track p.id) {
              <button
                sflBtn
                size="sm"
                type="button"
                role="radio"
                [variant]="chosen()?.id === p.id ? 'primary' : 'ghost'"
                [attr.aria-checked]="chosen()?.id === p.id"
                (click)="chosen.set(p)"
              >
                {{ label(p) }}
              </button>
            }
          </div>
        } @else if (query().trim()) {
          <p class="k-hint">No player found.</p>
        }
        <div class="k-field">
          <label for="claim-message">Message to the staff (optional)</label>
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
          This is me
        </button>
      </form>
    }
  `,
})
export class ClaimPlayerComponent {
  private readonly claims = inject(PlayerClaimsService);
  private readonly playersApi = inject(PlayersService);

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
                nickname: p.nickname,
                number: p.number ?? null,
              })),
            ),
          err: () => undefined,
        }),
      );
  }

  protected label(p: { nickname: string; number?: number | null }): string {
    return typeof p.number === 'number'
      ? `${p.nickname} #${p.number}`
      : p.nickname;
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
