import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * A shirt in the colour of the team with the number of the player (S10.182, item 7 of the design
 * review). A player without a number has a plain shirt. A picture next to the name: a screen
 * reader hears the number only with `named`.
 */
@Component({
  selector: 'sfl-shirt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.aria-hidden]': "named() && number() ? null : 'true'" },
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      display: block;
    }
    text {
      font: 700 21px var(--sfl-font-head);
      fill: var(--sfl-on-team-red);
      text-anchor: middle;
    }
  `,
  template: `
    <svg
      viewBox="0 0 64 60"
      [attr.width]="size()"
      [attr.height]="(size() * 60) / 64"
      [attr.role]="named() && number() ? 'img' : null"
      [attr.aria-label]="named() && number() ? 'Number ' + number() : null"
    >
      <path
        d="M22 2 C26 7 38 7 42 2 L52 5 L63 20 L53 28 L48 23 L48 59 L16 59 L16 23 L11 28 L1 20 L12 5 Z"
        [style.fill]="color()"
      />
      @if (number()) {
        <text
          x="32"
          y="40"
        >
          {{ number() }}
        </text>
      }
    </svg>
  `,
})
export class ShirtComponent {
  /** A CSS colour of the team. */
  readonly color = input.required<string>();
  readonly number = input<number | null | undefined>(null);
  readonly size = input(40);
  readonly named = input(false);
}
