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
import type { IGameDTO } from '@entities/game';
import { KIT } from '@shared/ui/kit';

/**
 * Takes a published game back to a draft: the number of the game against a slip of the hand, and
 * the reason (S10.35). Under the card and under the row of the list.
 */
@Component({
  selector: 'sfl-revoke-form',
  imports: [...KIT],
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
