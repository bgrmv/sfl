import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import type { SeasonCard } from '../model/season-cards';

/**
 * A season at a glance (S10.193, item 9 of the design review): who led it, how much was played,
 * which draft won more often. The drafts have no colour of a team: a colour belongs to the team,
 * not to its place (GLOSSARY «Команда»).
 */
@Component({
  selector: 'sfl-season-card',
  imports: [NgTemplateOutlet, RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    article {
      height: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding: 20px;
      background: var(--sfl-surface);
      color: var(--sfl-text);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    article.now {
      background: var(--sfl-score-bg);
    }
    h2 {
      font-size: 30px;
      line-height: 1.1;
    }
    .now h2 {
      color: var(--sfl-accent);
    }
    .links {
      display: flex;
      gap: 4px 16px;
      margin-left: auto;
    }
    .links a {
      padding: 4px 0;
    }
    .leader {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .leader > div {
      min-width: 0;
    }
    .name {
      font: 600 28px/1.15 var(--sfl-font-head);
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
    .numbers {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin: 0;
    }
    .numbers div {
      display: flex;
      flex-direction: column-reverse;
    }
    .numbers dd {
      margin: 0;
      font: 600 26px/1.1 var(--sfl-font-head);
    }
    .bar {
      display: flex;
      gap: 2px;
      height: 12px;
      margin-bottom: 6px;
    }
    .bar span {
      border-radius: 2px;
    }
    .first {
      background: var(--sfl-text);
    }
    .draws {
      box-sizing: border-box;
      border: 1px solid var(--sfl-muted);
    }
    .second {
      background: color-mix(in srgb, var(--sfl-muted) 75%, var(--sfl-surface));
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 14px;
    }
    .legend span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .legend i {
      width: 10px;
      height: 10px;
      border-radius: 2px;
    }
    .bests {
      margin: auto 0 0;
    }
    .bests div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 0;
      border-top: 1px solid var(--sfl-border);
    }
    .bests dt {
      flex: none;
    }
    .bests dd {
      margin: 0;
      text-align: right;
      font-weight: 700;
    }
    /* A target of 24 px at least (WCAG 2.5.8) */
    .bests a {
      display: inline-block;
      padding: 2px 0;
    }
    @media (max-width: 600px) {
      article {
        padding: 16px;
      }
      .links {
        margin-left: 0;
        width: 100%;
      }
    }
  `,
  template: `
    @let s = card();
    <ng-template
      #names
      let-people
    >
      @for (p of people.shown; track p.id; let i = $index, last = $last) {
        @if (i) {
          <span [textContent]="last && !people.more ? ' and ' : ', '"></span>
        }
        <a [routerLink]="['/players', p.id] | sflPage">
          <sfl-person-name [of]="p.id">
            <span [textContent]="p.name"></span>
          </sfl-person-name>
        </a>
        @if (p.deceased) {
          <sfl-memorial-ribbon />
        }
      }
      @if (people.more) {
        <span [textContent]="' and ' + people.more + ' more'"></span>
      }
    </ng-template>

    <article
      [class.now]="s.goesOn"
      [attr.data-theme]="s.goesOn ? 'dark' : null"
      [attr.aria-label]="'Season ' + s.label"
    >
      <header class="k-row">
        <h2>{{ s.label }}</h2>
        <sfl-badge [tone]="s.goesOn ? 'outline' : 'default'">
          {{ s.goesOn ? 'Goes on' : 'Finished' }}
        </sfl-badge>
        <span class="links">
          <a
            *sflPage="'/stats'"
            class="k-link"
            routerLink="/stats"
            [queryParams]="statsQuery()"
            [attr.aria-label]="'Statistics of ' + s.label"
          >
            Statistics
          </a>
          <a
            *sflPage="'/games'"
            class="k-link"
            routerLink="/games"
            [queryParams]="{ season: s.key }"
            [attr.aria-label]="'Games of ' + s.label"
          >
            Games
          </a>
        </span>
      </header>

      @if (s.leader; as p) {
        <div class="leader">
          <sfl-avatar
            [text]="p.ini"
            [size]="72"
            [src]="p.avatar"
          />
          <div>
            <p class="k-eyebrow">{{ s.goesOn ? 'Leader' : 'Best player' }}</p>
            <p class="name">
              <a [routerLink]="['/players', p.id] | sflPage">
                <sfl-person-name
                  [of]="p.id"
                  [text]="p.name"
                />
              </a>
              @if (p.deceased) {
                <sfl-memorial-ribbon />
              }
            </p>
            <p class="k-muted k-small">
              {{ s.points }}
              @if (s.ancientOnly) {
                · Ancient
              }
              @if (s.equal.shown.length) {
                · the same as
                <ng-container
                  [ngTemplateOutlet]="names"
                  [ngTemplateOutletContext]="{ $implicit: s.equal }"
                />
              }
            </p>
          </div>
        </div>
      }

      <dl class="numbers">
        <div>
          <dt class="k-muted k-small">games</dt>
          <dd>{{ s.games }}</dd>
        </div>
        <div>
          <dt class="k-muted k-small">goals a game</dt>
          <dd>{{ s.perGame }}</dd>
        </div>
        <div>
          <dt class="k-muted k-small">players</dt>
          <dd>{{ s.players }}</dd>
        </div>
      </dl>

      @if (s.drafts; as d) {
        <div>
          <div
            class="bar"
            aria-hidden="true"
          >
            @for (part of parts(); track part.kind) {
              <span
                [class]="part.kind"
                [style.flex]="part.games"
              ></span>
            }
          </div>
          <p class="legend k-muted k-small">
            <span>
              <i class="first"></i>
              1st draft won {{ d.first }}
            </span>
            <span>
              <i class="draws"></i>
              draws {{ d.draws }}
            </span>
            <span>
              <i class="second"></i>
              2nd draft won {{ d.second }}
            </span>
          </p>
        </div>
      }

      <dl class="bests">
        @for (b of s.bests; track b.title) {
          <div>
            <dt>{{ b.title }}</dt>
            <dd>
              <ng-container
                [ngTemplateOutlet]="names"
                [ngTemplateOutletContext]="{ $implicit: b.people }"
              />
              <span [textContent]="', ' + b.value"></span>
            </dd>
          </div>
        }
      </dl>
    </article>
  `,
})
export class SeasonCardComponent {
  readonly card = input.required<SeasonCard>();

  /** The whole season: who stopped playing is hidden there by default. */
  protected readonly statsQuery = computed(() => ({
    season: this.card().label.slice(1).replace('/', '-'),
    active: '0',
  }));

  protected readonly parts = computed(() => {
    const d = this.card().drafts;
    if (!d) return [];
    return (['first', 'draws', 'second'] as const)
      .map(kind => ({ kind, games: d[kind] }))
      .filter(part => part.games);
  });
}
