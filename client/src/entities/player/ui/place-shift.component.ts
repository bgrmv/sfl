import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PlaceShift } from '@sfl/domain';
import { PLAYER_TEXTS } from '../i18n';

/**
 * The shift of the place since the previous game: ▲2, ▼1, – or NEW (GLOSSARY «Тренд места»).
 * The arrow and the number say it, the colour only helps. Nothing without a shift.
 */
@Component({
  selector: 'sfl-place-shift',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.new]': "shift() === 'new'" },
  styles: `
    span {
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      white-space: nowrap;
    }
    .up {
      color: var(--sfl-pos);
    }
    .down {
      color: var(--sfl-neg);
    }
    .same {
      color: var(--sfl-muted);
    }
    .fresh {
      padding: 1px 6px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius-pill);
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.06em;
    }
  `,
  template: `
    @let s = shift();
    @if (s === 'new') {
      <span
        class="fresh"
        role="img"
        [attr.aria-label]="t().shift.freshName"
      >
        {{ t().shift.fresh }}
      </span>
    } @else if (s === 0) {
      <span
        class="same"
        role="img"
        [attr.aria-label]="t().shift.same"
      >
        –
      </span>
    } @else if (s !== undefined && s > 0) {
      <span
        class="up"
        role="img"
        [attr.aria-label]="t().shift.up(s)"
      >
        ▲{{ s }}
      </span>
    } @else if (s !== undefined) {
      <span
        class="down"
        role="img"
        [attr.aria-label]="t().shift.down(-s)"
      >
        ▼{{ -s }}
      </span>
    }
  `,
})
export class PlaceShiftComponent {
  readonly shift = input<PlaceShift | undefined>();
  protected readonly t = PLAYER_TEXTS;
}
