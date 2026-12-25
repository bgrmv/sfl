import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { KIT } from '@shared/ui/kit';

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
      <h3>Expected before the game</h3>
      <sfl-split-bar
        unit="%"
        [a]="expected()[0]"
        [b]="expected()[1]"
        [aLabel]="aName()"
        [bLabel]="bName()"
        [aColor]="aColor()"
        [bColor]="bColor()"
      />
    </div>
    @if (real(); as r) {
      <div data-real>
        <h3>Real, by the points of the teams</h3>
        <sfl-split-bar
          unit="%"
          [a]="r[0]"
          [b]="r[1]"
          [aLabel]="aName()"
          [bLabel]="bName()"
          [aColor]="aColor()"
          [bColor]="bColor()"
        />
      </div>
    }
    <p class="k-hint">
      An estimate, not a bet: the strength of the players by their careers
      before the game. Equal squads are 50%.
    </p>
  `,
})
export class GameForecastComponent {
  readonly expected = input.required<Percents>();
  /** `null`: the game is not played yet. */
  readonly real = input<Percents | null>(null);
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly aColor = input.required<string>();
  readonly bColor = input.required<string>();
}
