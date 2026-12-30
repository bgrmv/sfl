import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { IGameDTO } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { KIT } from '@shared/ui/kit';

/**
 * Takes a published game back to a draft: the number of the game against a slip of the hand, and
 * the reason (S10.35). Under the card and under the row of the list.
 */
@Component({
  selector: 'sfl-revoke-form',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form
      class="k-col"
      (submit)="$event.preventDefault(); send()"
      (keydown.escape)="cancelled.emit()"
    >
      <p class="k-small">
        The game goes back to a draft and leaves every rating; the statistics of
        its players are recalculated. Photos and comments stay.
      </p>
      <p
        class="k-small"
        data-votes
      >
        <b>Both confirmations are lost.</b>
        To publish it again its creator confirms first, then one more person;
        the half-time and the whole goal order are required, in an old season
        too.
      </p>
      @if (canEdit()) {
        <p class="k-small">
          Only a photo, a tag or a text? No revoke is needed:
          <a
            class="k-link"
            [routerLink]="
              ['/admin/wizard', game().season, game().number] | sflPage
            "
          >
            open the game and add it
          </a>
        </p>
      }
      <div class="k-field">
        <label [attr.for]="'number-' + game().id">
          Type the number of the game ({{ game().number }}) to confirm
        </label>
        <input
          class="k-input"
          inputmode="numeric"
          autocomplete="off"
          [id]="'number-' + game().id"
          [value]="typed()"
          (input)="typed.set($any($event.target).value)"
        />
      </div>
      <div class="k-field">
        <label [attr.for]="'reason-' + game().id">Reason (required)</label>
        <textarea
          class="k-textarea"
          [id]="'reason-' + game().id"
          maxlength="500"
          [value]="reason()"
          (input)="reason.set($any($event.target).value)"
        ></textarea>
      </div>
      <div class="k-row">
        <button
          sflBtn
          variant="danger"
          type="submit"
          [disabled]="!ready()"
        >
          Revoke
        </button>
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="cancelled.emit()"
        >
          Keep it published
        </button>
      </div>
    </form>
  `,
})
export class RevokeFormComponent {
  protected readonly canEdit = computed(() => this.auth.can('games.edit'));
  private readonly auth = inject(AuthService);
  readonly game = input.required<IGameDTO>();
  readonly busy = input(false);
  /** The reason, trimmed. */
  readonly revoked = output<string>();
  readonly cancelled = output<void>();

  protected readonly reason = signal('');
  protected readonly typed = signal('');
  protected readonly ready = computed(
    () =>
      !this.busy() &&
      this.reason().trim().length >= 3 &&
      this.typed().trim() === `${this.game().number}`,
  );

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => el.querySelector('input')?.focus());
  }

  protected send() {
    if (this.ready()) this.revoked.emit(this.reason().trim());
  }
}
