import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { GAMES_PORTION, GameService } from '@entities/game';
import { PlayersService, isDeceased } from '@entities/player';
import { seasonOf } from '@sfl/domain';
import {
  RATING_SYSTEMS,
  RatingSystemStore,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { KIT } from '@shared/ui/kit';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import {
  fiveNumbers,
  pickExample,
  points,
  shortAnswers,
  workedExample,
  type DetailId,
  type ExamplePerson,
} from '../model/scoring-short';
import { RulesTabsComponent } from './rules-tabs';
import { ScoringDetailsComponent } from './scoring-details';

/**
 * How points work in a minute (S10.196, item 12 of the design review): five numbers, one example
 * from a published game, three short answers; everything for organisers is under a button.
 */
@Component({
  selector: 'sfl-scoring-short',
  imports: [RouterLink, RulesTabsComponent, ScoringDetailsComponent, ...KIT],
  providers: [GameService, PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .numbers {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .numbers li {
      display: grid;
      align-content: start;
      gap: 4px;
      padding: 16px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .value,
    .total,
    .term b {
      font-family: var(--sfl-font-head);
      font-weight: 600;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .value {
      font-size: 52px;
      color: var(--sfl-accent);
    }
    .value.neg {
      color: var(--sfl-neg);
    }
    .value.zero {
      color: var(--sfl-muted);
    }
    .example {
      display: flex;
      align-items: center;
      gap: 12px 20px;
      min-height: 72px;
    }
    .sum {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 12px;
      min-width: 0;
      margin: 0;
    }
    .who {
      font-size: 17px;
    }
    .term {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
    }
    .term b {
      font-size: 28px;
    }
    .total {
      font-size: 44px;
      color: var(--sfl-accent);
    }
    .answers {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--sfl-gap);
    }
    .answers p {
      margin: 0 0 8px;
      color: var(--sfl-muted);
    }
    .more {
      min-height: 32px;
      padding: 4px 0;
      border: 0;
      background: none;
      color: var(--sfl-link);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
    }
    .more:hover {
      text-decoration: underline;
    }
    .more:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    .organisers {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .organisers p {
      margin: 0;
    }
    @media (max-width: 860px) {
      .answers {
        grid-template-columns: 1fr;
      }
      .numbers {
        grid-template-columns: 1fr;
        gap: 0;
        padding: 6px 16px;
        border: 1px solid var(--sfl-border);
        border-radius: var(--sfl-radius);
        background: var(--sfl-surface);
      }
      .numbers li {
        grid-template-columns: 52px minmax(0, 1fr);
        column-gap: 14px;
        row-gap: 0;
        padding: 10px 0;
        border: 0;
        border-radius: 0;
      }
      .numbers li + li {
        border-top: 1px solid var(--sfl-border);
      }
      .value {
        grid-row: span 2;
        align-self: center;
        font-size: 36px;
      }
      .term b {
        font-size: 22px;
      }
      .total {
        font-size: 34px;
      }
    }
  `,
  template: `
    <div
      class="k-page"
      *sflFeature="'FF_PUBLIC_SCORING_PAGE'"
    >
      <sfl-rules-tabs />
      <sfl-page-head
        title="How points work"
        [lead]="lead()"
      >
        <sfl-segmented
          label="Scoring system"
          data-testid="system-switch"
          [options]="systems"
          [value]="system()"
          (changed)="choose($event)"
        />
      </sfl-page-head>

      <ul
        class="numbers"
        aria-label="What gives points"
      >
        @for (n of numbers(); track n.id) {
          <li [attr.data-number]="n.id">
            <span
              class="value"
              [class.neg]="n.value < 0"
              [class.zero]="n.value === 0"
            >
              {{ points(n.value) }}
            </span>
            <strong>{{ n.title }}</strong>
            <span class="k-small k-muted">{{ n.note }}</span>
          </li>
        }
      </ul>

      @let e = example();
      <sfl-card
        flag="FF_PUBLIC_SCORING_SHORT"
        data-testid="example"
        [title]="e && !e.game ? 'An example' : 'A real example'"
        [link]="gameLink()"
        [linkLabel]="e?.game ? 'Open game ' + e!.game!.number : ''"
      >
        <div class="example">
          @if (e) {
            @if (e.shirt; as shirt) {
              <sfl-shirt
                [color]="shirt.color"
                [number]="shirt.number"
                [size]="64"
                [named]="true"
              />
            }
            <p class="sum">
              <span class="who">
                {{ e.name }}{{ e.game ? ' in game ' + e.game.number : '' }}:
              </span>
              @for (t of e.terms; track t.label) {
                <span class="term">
                  <b>{{ points(t.value) }}</b>
                  <span class="k-muted">for {{ t.label }}</span>
                </span>
              }
              <span class="term">
                <span class="k-muted">=</span>
                <b class="total">{{ total(e.total) }}</b>
                <strong>{{ e.total === 1 ? 'point' : 'points' }}</strong>
              </span>
            </p>
          } @else {
            <p class="k-muted">Looking for a game…</p>
          }
        </div>
      </sfl-card>

      <div class="answers">
        @for (a of answers(); track a.id) {
          <sfl-card
            flag="FF_PUBLIC_SCORING_SHORT"
            [title]="a.title"
            [attr.data-answer]="a.id"
          >
            <p>{{ a.text }}</p>
            <button
              type="button"
              class="more"
              (click)="open(a.id)"
            >
              {{ a.more }}
            </button>
          </sfl-card>
        }
      </div>

      <sfl-card flag="FF_PUBLIC_SCORING_SHORT">
        <div class="organisers">
          <div>
            <strong id="points-details-title">Details for organisers</strong>
            <p class="k-small k-muted">
              Rule numbers, decisions, examples and the known differences
              between the code and the rule
            </p>
          </div>
          <button
            sflBtn
            type="button"
            variant="secondary"
            aria-controls="points-details"
            aria-describedby="points-details-title"
            [attr.aria-expanded]="details()"
            (click)="details.set(!details())"
          >
            {{ details() ? 'Hide' : 'Show' }}
          </button>
        </div>
      </sfl-card>
      <div id="points-details">
        @if (details()) {
          <sfl-scoring-details />
        }
      </div>
    </div>
  `,
})
export class ScoringShortComponent {
  private readonly store = inject(RatingSystemStore);
  private readonly games = inject(GameService);
  private readonly players = inject(PlayersService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly system = this.store.system;
  protected readonly systems = RATING_SYSTEMS;
  protected readonly points = points;
  protected readonly details = signal(false);

  protected readonly numbers = computed(() => fiveNumbers(this.system()));
  protected readonly answers = computed(() => shortAnswers(this.system()));
  protected readonly lead = computed(() =>
    this.system() === 'Positional'
      ? 'Points are goals, assists and a bonus for the result by your position. Positional counts from S26/27.'
      : 'Points are goals and assists. That is the whole Ancient system.',
  );

  /** `undefined` while it is asked; without an answer the page has the example of the spec. */
  private readonly found = toSignal(
    forkJoin({ games: this.latestGames(), people: this.people() }).pipe(
      catchError(() => of(null)),
    ),
  );
  protected readonly example = computed(() => {
    const found = this.found();
    if (found === undefined) return null;
    return (
      (found && pickExample(found.games, found.people, this.system())) ||
      workedExample(this.system())
    );
  });
  protected readonly gameLink = computed(() => {
    const game = this.example()?.game;
    return game ? `/games/details/${game.season}/${game.number}` : null;
  });

  protected total(value: number) {
    return value < 0 ? points(value) : String(value);
  }

  protected choose(system: string) {
    this.store.choose(system as RatingSystemName);
  }

  /** Opens the details at the part that says more and moves the focus there. */
  protected open(id: DetailId) {
    this.details.set(true);
    afterNextRender(
      () => {
        const part = this.document.getElementById(`points-${id}`);
        part?.focus({ preventScroll: true });
        part?.scrollIntoView?.({ block: 'start' });
      },
      { injector: this.injector },
    );
  }

  /** The newest games; a season that has just begun is helped by the one before. */
  private latestGames() {
    const season = seasonOf(new Date());
    return this.games
      .findPublished(season, 0)
      .pipe(
        switchMap(games =>
          games.length >= GAMES_PORTION
            ? of(games)
            : this.games
                .findPublished(season - 1, 0)
                .pipe(map(before => [...games, ...before])),
        ),
      );
  }

  /** Not a person who died: an example is no place for a ribbon. */
  private people() {
    return this.players
      .find()
      .pipe(
        map(
          players =>
            new Map<string, ExamplePerson>(
              players
                .filter(p => !isDeceased(p) && p.displayName)
                .map(p => [p.id, { name: p.displayName, number: p.number }]),
            ),
        ),
      );
  }
}
