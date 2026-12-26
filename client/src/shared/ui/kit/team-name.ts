import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { LEAGUE_TEXTS } from '@shared/i18n/league';

/**
 * The name of a team (GLOSSARY: Команда): in "Team Andy" the word is quiet and the captain stands
 * out (owner 2026-12-25, S10.182); "Yellow" and "Red" of a team without a captain are as they are.
 * `textContent` keeps the text exactly "Team Andy", without the spaces of the template.
 * The quiet colour comes from the text around it, so it fits any background.
 */
@Component({
  selector: 'sfl-team-name',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .word {
      font-weight: 400;
      color: color-mix(in srgb, currentColor 75%, transparent);
    }
    .captain {
      font-weight: 700;
    }
  `,
  template: `
    @if (captain(); as name) {
      <span
        class="word"
        [textContent]="t().teamPrefix"
      ></span>
      <span
        class="captain"
        data-captain
        [textContent]="name"
      ></span>
    } @else {
      <span [textContent]="name()"></span>
    }
  `,
})
export class TeamNameComponent {
  /** As `teamLabels` gives it in the language of the page: "Team <captain>" or the colour. */
  readonly name = input.required<string>();
  protected readonly t = LEAGUE_TEXTS;
  protected readonly captain = computed(() => {
    const prefix = this.t().teamPrefix;
    return this.name().startsWith(prefix)
      ? this.name().slice(prefix.length)
      : '';
  });
}
