import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { PlaceShift } from '@sfl/domain';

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
        aria-label="New in the table"
      >
        NEW
      </span>
    } @else if (s === 0) {
      <span
        class="same"
        role="img"
        aria-label="Same place"
      >
        –
      </span>
    } @else if (s !== undefined && s > 0) {
      <span
        class="up"
        role="img"
        [attr.aria-label]="'Up ' + s"
      >
        ▲{{ s }}
      </span>
    } @else if (s !== undefined) {
      <span
        class="down"
        role="img"
        [attr.aria-label]="'Down ' + -s"
      >
        ▼{{ -s }}
      </span>
    }
  `,
})
export class PlaceShiftComponent {
  readonly shift = input<PlaceShift | undefined>();
}
