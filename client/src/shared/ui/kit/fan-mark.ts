import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  computed,
} from '@angular/core';
import { FeatureService } from './feature';
import { IconComponent } from './icon';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';

/**
 * The mark of a fan next to a name (S10.141, GLOSSARY: Болельщик): the scarf. Alone it is an
 * image named "Fan" for screen readers; with `text` it is a badge with the icon and the words,
 * as in the profile and on the page of a player. Not a role: it never says what one may do.
 * Shown only with `FF_PUBLIC_GAME_FANS`, so every place of the mark follows the one flag.
 */
@Component({
  selector: 'sfl-fan-mark',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      color: var(--sfl-accent);
      vertical-align: middle;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 10px;
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
      white-space: nowrap;
    }
  `,
  template: `
    @if (on() && text()) {
      <span
        class="badge"
        data-fan-badge
      >
        <sfl-icon
          name="fan"
          [size]="14"
        />
        {{ text() }}
      </span>
    } @else if (on()) {
      <span
        role="img"
        [attr.aria-label]="t().fan"
        [attr.title]="t().fan"
        data-fan-mark
      >
        <sfl-icon
          name="fan"
          [size]="size()"
        />
      </span>
    }
  `,
})
export class FanMarkComponent {
  /** The words of the badge; empty: the icon alone, named "Fan". */
  readonly text = input('');
  protected readonly t = KIT_TEXTS;
  readonly size = input(16);
  private readonly features = inject(FeatureService);
  protected readonly on = computed(() =>
    this.features.isOn('FF_PUBLIC_GAME_FANS'),
  );
}

/** The words of the badge of a fan (S10.141): the games he came to, `Fan · 1 game`. */
export function fanGamesText(games: number): string {
  return `${KIT_TEXTS().fan} · ${LEAGUE_TEXTS().games(games)}`;
}
