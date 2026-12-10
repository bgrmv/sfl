import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  detailInfo,
  positionName,
  roleInfo,
  type EnumPlayerPosition,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import { IconComponent } from './icon';

/**
 * A position in a table or a list (GLOSSARY: Position): the icon and the code of the direction
 * (or of the role when there is none) with the full name in a tooltip and for screen readers.
 */
@Component({
  selector: 'sfl-position-badge',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .none {
      color: var(--sfl-muted);
      font-weight: 400;
    }
  `,
  template: `
    @if (role()) {
      <span [attr.title]="name()">
        <sfl-icon
          [name]="icon()"
          [size]="size()"
        />
      </span>
      <span
        [attr.title]="name()"
        aria-hidden="true"
      >
        {{ code() }}
      </span>
      <span class="k-visually-hidden">{{ name() }}</span>
    } @else {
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
  readonly size = input(16);
  /** What stands for "no position". */
  readonly empty = input('—');

  protected readonly name = computed(() =>
    positionName(
      (this.role() ?? null) as EnumPlayerPosition | null,
      (this.detail() ?? null) as EnumPlayerPositionDetail | null,
    ),
  );
  protected readonly code = computed(() => this.detail() || this.role() || '');
  protected readonly icon = computed(() => {
    const d = this.detail();
    if (d) {
      const info = detailInfo(d);
      if (info && info.role === this.role()) return info.icon;
    }
    return roleInfo(this.role() ?? '')?.icon ?? 'position';
  });
}
