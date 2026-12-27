import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { PersonNameComponent } from '@shared/ui/kit';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { CAPTAINS_TEXTS } from '../i18n';

interface Side {
  id: string | null;
  /** `null`: the winner of the game before, not known yet. */
  name: string | null;
  seed: number | null;
  won: boolean;
}

/** The play-off as a bracket: the lines lead from a pair to the game of its winner (S10.190). */
@Component({
  selector: 'sfl-captains-bracket',
  imports: [PersonNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      align-items: stretch;
      gap: 32px;
      overflow-x: auto;
    }
    section {
      display: flex;
      flex: 1 1 0;
      flex-direction: column;
      min-width: 128px;
    }
    h3,
    .champion span {
      margin: 0 0 8px;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .games {
      display: flex;
      flex: 1;
      flex-direction: column;
      justify-content: space-around;
      position: relative;
    }
    /* The upright between the two games that lead to one */
    .join {
      position: absolute;
      left: calc(100% + 14px);
      border-left: 2px solid var(--sfl-chip);
    }
    .game {
      position: relative;
      margin-block: 6px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      font-size: var(--sfl-fs-sm);
    }
    .side {
      display: flex;
      gap: 8px;
      padding: 8px 10px;
      font-weight: 600;
    }
    .side + .side {
      border-top: 1px solid var(--sfl-border);
    }
    .side.won {
      color: var(--sfl-accent);
    }
    .seed {
      min-width: 1ch;
      font-weight: 400;
      color: var(--sfl-muted);
    }
    .score {
      padding: 0 10px 6px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    /* The line to the next round: out of every game, then into the one it leads to */
    .game::after,
    section + section .game::before,
    .champion::before {
      content: '';
      position: absolute;
      top: 50%;
      width: 16px;
      border-top: 2px solid var(--sfl-chip);
    }
    .game::after {
      left: 100%;
    }
    section + section .game::before,
    .champion::before {
      right: 100%;
    }
    .champion {
      position: relative;
      align-self: center;
      flex: 0 1 auto;
      min-width: 90px;
      text-align: center;
    }
    .champion b {
      display: block;
      font: 700 28px/1.1 var(--sfl-font-head);
      color: var(--sfl-accent);
    }
    @media (max-width: 720px) {
      :host {
        gap: 24px;
      }
      .game::after,
      section + section .game::before,
      .champion::before {
        width: 12px;
      }
      section {
        min-width: 104px;
      }
      .join {
        left: calc(100% + 10px);
      }
      /* Nobody yet: the width goes to the names */
      .champion.unknown {
        display: none;
      }
      section:nth-last-child(2):has(+ .unknown) .game::after {
        display: none;
      }
    }
  `,
  template: `
    @for (r of rounds(); track r.name) {
      <section [attr.aria-label]="r.name">
        <h3>{{ r.name }}</h3>
        <div class="games">
          @for (m of r.matches; track $index) {
            <div
              class="game"
              [attr.data-game]="m.game"
            >
              @for (s of [m.a, m.b]; track $index) {
                <div
                  class="side"
                  [class.won]="s.won"
                >
                  @if (s.seed) {
                    <span class="seed">{{ s.seed }}</span>
                    &ngsp;
                  }
                  <span>
                    <sfl-person-name
                      [of]="s.id"
                      [text]="s.name ?? t().winner"
                    />
                  </span>
                </div>
              }
              @if (m.score) {
                <div class="score">
                  {{ l().game(m.game ?? '') }} · {{ m.score }}
                </div>
              }
            </div>
          }
          @for (j of joins(r.matches.length); track j.top) {
            <i
              class="join"
              aria-hidden="true"
              [style.top.%]="j.top"
              [style.height.%]="j.height"
            ></i>
          }
        </div>
      </section>
    }
    <div
      class="champion"
      [class.unknown]="!champion()"
    >
      <span>{{ t().champion }}</span>
      &ngsp;
      <b>
        <sfl-person-name
          [of]="championId()"
          [text]="champion() ?? '?'"
        />
      </b>
    </div>
  `,
})
export class CaptainsBracketComponent {
  protected readonly t = computed(() => CAPTAINS_TEXTS().playoff);
  protected readonly l = LEAGUE_TEXTS;
  readonly rounds = input.required<
    readonly {
      name: string;
      matches: readonly {
        a: Side;
        b: Side;
        score: string;
        game: number | null;
      }[];
    }[]
  >();
  readonly champion = input<string | null>(null);
  readonly championId = input<string | null>(null);
  /** The games of a round stand evenly: the first two lead to one game, the next two to another. */
  protected joins(games: number) {
    return Array.from({ length: Math.floor(games / 2) }, (_, i) => ({
      top: ((2 * i + 0.5) / games) * 100,
      height: 100 / games,
    }));
  }
}
