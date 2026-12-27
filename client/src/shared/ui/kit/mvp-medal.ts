import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { MvpPlace } from '@sfl/schemas';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { IconComponent } from './icon';

/** The colour of the medal of each place, a token of the theme. */
export const MVP_MEDAL_COLORS: Record<MvpPlace, string> = {
  1: 'var(--sfl-gold)',
  2: 'var(--sfl-silver)',
  3: 'var(--sfl-bronze)',
};

/**
 * The medal of an MVP (S10.101, S10.178), the same on every page: the colour of the place, its
 * number, an outline and a hatched field. Alone it is an image named "Bronze MVP"; `decorative`
 * where the name of the medal is written next to it.
 */
@Component({
  selector: 'sfl-mvp-medal',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.color]': 'color()',
    '[attr.role]': "decorative() ? null : 'img'",
    '[attr.aria-label]': 'decorative() ? null : label()',
    '[attr.aria-hidden]': "decorative() ? 'true' : null",
    '[attr.title]': 'label()',
    '[attr.data-mvp-medal]': 'place()',
  },
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      vertical-align: middle;
    }
  `,
  template: `
    <sfl-icon
      [name]="'medal-' + place()"
      [size]="size()"
    />
  `,
})
export class MvpMedalComponent {
  readonly place = input.required<MvpPlace>();
  /** Under 18 the number is hard to read. */
  readonly size = input(20);
  readonly decorative = input(false);
  protected readonly color = computed(() => MVP_MEDAL_COLORS[this.place()]);
  protected readonly label = computed(
    () => LEAGUE_TEXTS().mvpMedals[this.place()],
  );
}
