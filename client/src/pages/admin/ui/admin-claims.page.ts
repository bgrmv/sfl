import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { PlayerClaim } from '@sfl/schemas';
import { withNumber } from '@entities/player';
import { KIT } from '@shared/ui/kit';
import { AdminClaimsQueue } from '../model/claims-queue';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

/**
 * "This is me" claims (S10.91, ADR 0027). LIVE (FF_ADMIN_PAGE_CLAIMS): the person as
 * registered and as Google says, next to the player; Approve merges the person
 * into the user of the player, Turn down needs a reason the person sees.
 */
@Component({
  selector: 'sfl-admin-claims-page',
  imports: [DateTextPipe, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PAGE_CLAIMS'"
    >
      <sfl-page-head
        title="Player claims"
        lead='People who say "This is me" about a player. Approve links the account to the player; the person signs in again.'
      />
      <sfl-card
        flag="FF_ADMIN_PAGE_CLAIMS"
        [title]="'Waiting · ' + queue().length"
      >
        @if (loading()) {
          <sfl-state kind="loading" />
        } @else if (!queue().length) {
          <sfl-state
            title="No claims"
            text="New claims from the profile page appear here."
          />
        } @else {
          <ul class="k-list">
            @for (c of queue(); track c.id) {
              <li class="claim">
                <div class="side">
                  <span class="k-label">Person</span>
                  <b>
                    <sfl-person-name
                      [name]="c.claimant?.name ?? ''"
                      [nickname]="c.claimant?.nickname ?? ''"
                      [surname]="c.claimant?.surname ?? ''"
                    />
                  </b>
                  &ngsp;
                  @if (c.claimant?.google; as g) {
                    <span class="k-small k-muted">
                      Google: {{ g.name || '—' }} · {{ g.email }}
                    </span>
                  }
                  @if (c.claimant?.id; as id) {
                    <a
                      class="k-small"
                      [routerLink]="['/admin/users', id] | sflPage"
                    >
                      account
                    </a>
                  }
                </div>
                <div class="side">
                  <span class="k-label">Player</span>
                  <b>
                    <sfl-person-name
                      [name]="c.player.name"
                      [nickname]="c.player.nickname"
                      [surname]="c.player.surname"
                      [text]="withNumber(c.player)"
                    />
                  </b>
                  &ngsp;
                  <span class="k-small k-muted">
                    <sfl-person-name
                      [name]="c.player.name ?? ''"
                      [nickname]="c.player.nickname"
                      [surname]="c.player.surname ?? ''"
                      [text]="c.player.nickname"
                    />
                  </span>
                </div>
                <div class="k-grow">
                  @if (c.message) {
                    <div class="text">{{ c.message }}</div>
                  }
                  <span class="k-small k-muted">
                    {{ c.createdAt | sflDate: 'time' }}
                  </span>
                </div>
                @if (rejecting() === c.id) {
                  <input
                    class="k-input"
                    maxlength="500"
                    aria-label="Why the claim is turned down"
                    placeholder="Why (the person sees it)"
                    [value]="reason()"
                    (input)="reason.set($any($event.target).value)"
                  />
                  <button
                    sflBtn
                    size="sm"
                    variant="danger"
                    type="button"
                    [disabled]="!reason().trim()"
                    (click)="reject(c)"
                  >
                    Turn down
                  </button>
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    (click)="rejecting.set(null)"
                  >
                    Cancel
                  </button>
                } @else {
                  <button
                    sflBtn
                    size="sm"
                    type="button"
                    (click)="approve(c)"
                  >
                    Approve
                  </button>
                  <button
                    sflBtn
                    size="sm"
                    variant="ghost"
                    type="button"
                    (click)="startReject(c)"
                  >
                    Reject
                  </button>
                }
              </li>
            }
          </ul>
        }
      </sfl-card>
    </div>
  `,
  styles: `
    .claim {
      flex-wrap: wrap;
    }
    .side {
      display: flex;
      flex-direction: column;
      min-width: 180px;
    }
    .text {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }
  `,
})
export class AdminClaimsPageComponent {
  protected readonly withNumber = withNumber;
  private readonly claims = inject(AdminClaimsQueue);

  protected readonly queue = this.claims.queue;
  protected readonly loading = this.claims.loading;
  protected readonly rejecting = signal<string | null>(null);
  protected readonly reason = signal('');

  constructor() {
    this.claims.load();
  }

  protected approve(claim: PlayerClaim) {
    this.claims.approve(claim);
  }

  protected startReject(claim: PlayerClaim) {
    this.reason.set('');
    this.rejecting.set(claim.id);
  }

  protected reject(claim: PlayerClaim) {
    const reason = this.reason().trim();
    if (!reason) return;
    this.claims.reject(claim, reason);
    this.rejecting.set(null);
  }
}
