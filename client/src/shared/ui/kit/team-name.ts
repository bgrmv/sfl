import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { PersonNameComponent } from './person-name';

/**
 * The name of a team (GLOSSARY: Команда): in "Team Andy" the word is quiet and the captain stands
 * out (owner 2026-12-25, S10.182); "Yellow" and "Red" of a team without a captain are as they are.
 * `textContent` keeps the text exactly "Team Andy", without the spaces of the template.
 * The quiet colour comes from the text around it, so it fits any background.
 */
@Component({
  selector: 'sfl-team-name',
  imports: [PersonNameComponent],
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
      <sfl-person-name
        [of]="person()"
        [text]="name"
      >
        <span
          class="captain"
          data-captain
          [textContent]="name"
        ></span>
      </sfl-person-name>
    } @else {
      <span [textContent]="name()"></span>
    }
  `,
})
export class TeamNameComponent {
  /** As `teamLabels` gives it in the language of the page: "Team <captain>" or the colour. */
  readonly name = input.required<string>();
  /** The player id of the captain, for the hint at the name. */
  readonly person = input<string | null | undefined>(null);
  protected readonly t = LEAGUE_TEXTS;
  protected readonly captain = computed(() => {
    const prefix = this.t().teamPrefix;
    return this.name().startsWith(prefix)
      ? this.name().slice(prefix.length)
      : '';
  });
}
