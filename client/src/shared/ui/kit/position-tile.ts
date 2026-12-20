import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { positionInfo, roleInfo } from '@sfl/schemas';

/**
 * The tile of a position, like the cells of the board (GLOSSARY: Position, ADR 0032): the code
 * is the sign. Two cells, the letter of the role on the neutral one and the letter of the
 * direction on the colour of its side (sea, centre, dune); a role without a direction is one
 * cell with its code. The stripe on the left is the team. Hidden from screen readers: the
 * full name goes next to it (`sfl-position-badge`) or into the label of its control.
 */
@Component({
  selector: 'sfl-position-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '[class.dense]': 'dense()',
    '[class.team]': '!!team()',
    '[style.--team]': 'team() || null',
    '[attr.data-code]': 'code()',
    '[attr.data-side]': 'side()',
  },
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      gap: 1px;
      vertical-align: middle;
      font-family: var(--sfl-font-head);
      font-size: var(--sfl-fs-sm);
      font-weight: 600;
      line-height: 1;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      font-variant-numeric: tabular-nums;
    }
    :host(.dense) {
      font-size: var(--sfl-fs-xs);
    }
    :host(.team) {
      padding-left: 3px;
      border-radius: var(--sfl-radius);
      background: var(--team);
    }
    .cell {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.45em;
      height: 1.7em;
      padding: 0 0.3em;
      background: var(--sfl-chip);
      color: var(--sfl-text);
    }
    .cell:first-child {
      border-radius: var(--sfl-radius) 0 0 var(--sfl-radius);
    }
    .cell:last-child {
      border-radius: 0 var(--sfl-radius) var(--sfl-radius) 0;
    }
    .cell:only-child {
      border-radius: var(--sfl-radius);
    }
    :host(.team) .cell:first-child {
      border-top-left-radius: 0;
      border-bottom-left-radius: 0;
    }
    .dir {
      background: var(--side);
      color: var(--on-side);
    }
  `,
  template: `
    @if (info(); as i) {
      <span
        class="cell role"
        [textContent]="roleLetter()"
      ></span>
      <span
        class="cell dir"
        [style.--side]="'var(--sfl-side-' + i.side + ')'"
        [style.--on-side]="'var(--sfl-on-side-' + i.side + ')'"
        [textContent]="i.letter"
      ></span>
    } @else if (role()) {
      <span
        class="cell role"
        [textContent]="role()"
      ></span>
    }
  `,
})
export class PositionTileComponent {
  readonly role = input<string | null | undefined>(null);
  readonly detail = input<string | null | undefined>(null);
  /** A CSS colour of the team (`var(--sfl-team-red)`): the stripe on the left. */
  readonly team = input<string | null | undefined>(null);
  /** The smaller size for the dense lines of a list. */
  readonly dense = input(false);

  protected readonly info = computed(() =>
    positionInfo(this.role(), this.detail()),
  );
  protected readonly roleLetter = computed(
    () => roleInfo(this.role() ?? '')?.letter ?? '',
  );
  protected readonly code = computed(() =>
    this.info() ? this.info()!.short : (this.role() ?? ''),
  );
  protected readonly side = computed(() => this.info()?.side ?? null);
}
