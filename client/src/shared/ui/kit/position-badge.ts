import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  positionName,
  type EnumPlayerPosition,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import { PositionTileComponent } from './position-tile';

/**
 * A position in a table or a list (GLOSSARY: Position, ADR 0032): the tile of the board with the
 * code (`DS`, or the role alone without a direction), the full name in a tooltip and for screen
 * readers. Optionally the name is written next to the tile.
 */
@Component({
  selector: 'sfl-position-badge',
  imports: [PositionTileComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .name {
      color: var(--sfl-muted);
    }
    .none {
      color: var(--sfl-muted);
    }
  `,
  template: `
    @if (role()) {
      <sfl-position-tile
        [attr.title]="name()"
        [role]="role()"
        [detail]="detail()"
        [team]="team()"
        [dense]="dense()"
      />
      @if (named()) {
        <span
          class="name"
          aria-hidden="true"
        >
          {{ name() }}
        </span>
      }
      <span class="k-visually-hidden">{{ name() }}</span>
    } @else if (empty()) {
      <span
        class="none"
        title="No position"
      >
        {{ empty() }}
      </span>
    }
  `,
})
export class PositionBadgeComponent {
  readonly role = input<EnumPlayerPosition | string | null | undefined>(null);
  readonly detail = input<EnumPlayerPositionDetail | string | null | undefined>(
    null,
  );
  /** A CSS colour of the team: the stripe of the tile. */
  readonly team = input<string | null | undefined>(null);
  readonly dense = input(false);
  /** Writes the full name next to the tile. */
  readonly named = input(false);
  /** What stands for "no position"; empty shows nothing. */
  readonly empty = input('—');

  protected readonly name = computed(() =>
    positionName(
      (this.role() ?? null) as EnumPlayerPosition | null,
      (this.detail() ?? null) as EnumPlayerPositionDetail | null,
    ),
  );
}
