import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT_TEXTS } from '@shared/i18n/kit';

/**
 * A shirt in the colour of the team with the number of the player (S10.182, item 7 of the design
 * review). A player without a number has a plain shirt. A picture next to the name: a screen
 * reader hears the number only with `named`. The cloth keeps the colour of the team in both themes
 * (S10.50): the light one darkens the yellow for lines and text; the outline shows on a light page.
 */
@Component({
  selector: 'sfl-shirt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.aria-hidden]': "label() ? null : 'true'" },
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      display: block;
    }
    path {
      stroke: var(--sfl-on-team-red);
      stroke-width: 1.5;
    }
    text {
      font: 700 21px var(--sfl-font-head);
      fill: var(--sfl-on-team-red);
      text-anchor: middle;
    }
    .band {
      fill: #fff;
      stroke: #0d0c0a;
      stroke-width: 1;
    }
    .band-letter {
      font: 700 9px var(--sfl-font-body);
      fill: #0d0c0a;
    }
  `,
  template: `
    <svg
      data-theme="dark"
      viewBox="0 0 64 60"
      [attr.width]="size()"
      [attr.height]="(size() * 60) / 64"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label()"
    >
      <path
        d="M22 2 C26 7 38 7 42 2 L52 5 L63 20 L53 28 L48 23 L48 59 L16 59 L16 23 L11 28 L1 20 L12 5 Z"
        [style.fill]="color()"
      />
      @if (captain()) {
        <polygon
          class="band"
          points="56.4,11 61,17.3 51.2,26.2 48,23 48,17.8"
        />
        <!-- On a small shirt the letter is a smudge: the white band says it alone -->
        @if (size() >= 40) {
          <text
            class="band-letter"
            x="54.6"
            y="21.2"
            transform="rotate(-39 54.6 18)"
          >
            C
          </text>
        }
      }
      @if (number()) {
        <text
          class="number"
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
  /** The captain wears a white armband with a C on the sleeve (S10.190). */
  readonly captain = input(false);
  protected readonly label = computed(() => {
    const number = this.number();
    if (!this.named() || !number) return null;
    const t = KIT_TEXTS();
    return this.captain() ? t.shirtCaptain(number) : t.shirt(number);
  });
}
