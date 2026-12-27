import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { GAME_TEXTS } from '../i18n';

type Percents = readonly [number, number];

/** The forecast of a game and, once it is played, the reality on the same scale (S10.149). */
@Component({
  selector: 'sfl-game-forecast',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: var(--sfl-gap);
    }
    h3 {
      margin: 0 0 4px;
      font: 600 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div data-expected>
      <h3>{{ t().expected }}</h3>
      <sfl-split-bar
        unit="%"
        [a]="expected()[0]"
        [b]="expected()[1]"
        [aLabel]="aName()"
        [aPerson]="aPerson()"
        [bLabel]="bName()"
        [bPerson]="bPerson()"
        [aColor]="aColor()"
        [bColor]="bColor()"
      />
    </div>
    @if (real(); as r) {
      <div data-real>
        <h3>{{ t().real }}</h3>
        <sfl-split-bar
          unit="%"
          [a]="r[0]"
          [b]="r[1]"
          [aLabel]="aName()"
          [aPerson]="aPerson()"
          [bLabel]="bName()"
          [bPerson]="bPerson()"
          [aColor]="aColor()"
          [bColor]="bColor()"
        />
      </div>
    }
    <p class="k-hint">
      {{ t().hint }}
    </p>
  `,
})
export class GameForecastComponent {
  protected readonly t = computed(() => GAME_TEXTS().forecast);
  readonly expected = input.required<Percents>();
  /** `null`: the game is not played yet. */
  readonly real = input<Percents | null>(null);
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
}
