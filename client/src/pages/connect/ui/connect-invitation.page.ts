import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { InvitationPreview } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { InvitationService } from '../api/invitation.service';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { CONNECT_TEXTS } from '../i18n';

type State = 'loading' | 'ready' | 'unavailable' | 'connected';

/**
 * The page of a one-day link (S8.13, ADR 0021): the card of the player and the
 * button to Google. The same page answers `/connect/failed` (the return from a
 * refused sign-in) and `/connected`. An unknown, spent, expired and revoked
 * link look the same: the page does not tell which links exist.
 */
@Component({
  selector: 'sfl-connect-invitation-page',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page"
      style="max-width:520px"
    >
      @switch (state()) {
        @case ('loading') {
          <p
            class="k-muted"
            role="status"
          >
            {{ t().checking }}
          </p>
        }
        @case ('ready') {
          <sfl-card [title]="t().title">
            <p>
              <span class="k-eyebrow">{{ t().yours }}</span>
              <strong class="player">
                <sfl-person-name
                  [name]="preview()?.player?.displayName"
                  [nickname]="nickname()"
                />
              </strong>
              &ngsp;
              @if (nickname()) {
                <span class="k-muted">{{ nickname() }}</span>
              }
            </p>
            <a
              sflBtn
              [href]="startUrl()"
            >
              {{ words().google }}
            </a>
            <p class="k-hint">
              {{ t().hint }}
            </p>
          </sfl-card>
        }
        @case ('connected') {
          <sfl-card [title]="t().done">
            <p>{{ t().doneText }}</p>
            <div class="k-row">
              <a
                *sflPage="'/profile'"
                sflBtn
                routerLink="/profile"
              >
                {{ t().profile }}
              </a>
              <a
                *sflPage="'/players'"
                sflBtn
                variant="ghost"
                routerLink="/players"
              >
                {{ t().players }}
              </a>
            </div>
          </sfl-card>
        }
        @default {
          <sfl-card [title]="t().failed">
            <p>
              {{ t().failedText }}
            </p>
            <a
              sflBtn
              routerLink="/home"
            >
              {{ t().site }}
            </a>
          </sfl-card>
        }
      }
    </div>
  `,
  styles: `
    .player {
      display: block;
      font-size: var(--sfl-fs-h2-compact);
    }
  `,
})
export class ConnectInvitationPageComponent {
  protected readonly t = CONNECT_TEXTS;
  protected readonly words = ACCOUNT_TEXTS;
  private readonly route = inject(ActivatedRoute);
  private readonly invitations = inject(InvitationService);

  private readonly token = this.route.snapshot.paramMap.get('token') ?? '';
  private readonly result = this.route.snapshot.data['result'] as
    'failed' | 'connected' | undefined;

  protected readonly state = signal<State>(
    this.result === 'connected'
      ? 'connected'
      : this.result === 'failed' || !this.token
        ? 'unavailable'
        : 'loading',
  );
  protected readonly preview = signal<InvitationPreview | null>(null);

  protected readonly nickname = computed(
    () => this.preview()?.player.nickname ?? '',
  );
  protected readonly startUrl = computed(() =>
    this.invitations.googleStartUrl(this.token),
  );

  constructor() {
    if (this.state() !== 'loading') return;
    this.invitations.preview(this.token).subscribe({
      next: preview => {
        this.preview.set(preview);
        this.state.set('ready');
      },
      error: () => this.state.set('unavailable'),
    });
  }
}
