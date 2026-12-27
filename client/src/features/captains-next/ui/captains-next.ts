import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { teamColorVar } from '@entities/team';
import { KIT } from '@shared/ui/kit';
import type { NextDuel } from '../model/next-duel';
import { CAPTAINS_NEXT_TEXTS } from '../i18n';

/**
 * The two captains of the next Saturday face to face, on the black board of the league (S10.190).
 * Captains and Home (S10.199) show it; an element with `more` stands at the end of the title.
 */
@Component({
  selector: 'sfl-captains-next',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 18px;
      padding: 24px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
      color: var(--sfl-text);
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 14px;
    }
    h2 {
      margin: 0;
      font: 700 var(--sfl-fs-label) var(--sfl-font-body);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .duel {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 24px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .side {
      display: flex;
      align-items: center;
      gap: 24px;
      min-width: 0;
    }
    .side.r {
      flex-direction: row-reverse;
      text-align: right;
    }
    .who {
      display: grid;
      gap: 6px;
      min-width: 0;
      justify-items: start;
    }
    .r .who {
      justify-items: end;
    }
    .draft {
      font-size: var(--sfl-fs-label);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .name {
      font: 700 clamp(22px, 4.4vw, 48px) / 1.15 var(--sfl-font-head);
      text-transform: uppercase;
      overflow-wrap: anywhere;
    }
    .name a {
      color: inherit;
      text-decoration: none;
    }
    .name a[href]:hover {
      color: var(--sfl-accent);
    }
    .record {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .record b {
      font: 700 22px var(--sfl-font-head);
      color: var(--sfl-accent);
    }
    .vs {
      font: 700 clamp(24px, 5vw, 56px) / 1 var(--sfl-font-head);
      color: var(--sfl-accent);
    }
    footer {
      display: grid;
      gap: 12px;
      padding-top: 16px;
      border-top: 1px solid var(--sfl-border);
      font-size: var(--sfl-fs-sm);
    }
    p {
      margin: 0;
    }
    .spare {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      margin: 0;
      padding: 0;
      list-style: none;
      color: var(--sfl-muted);
    }
    .spare li {
      color: var(--sfl-text);
      font-weight: 600;
    }
    /* A phone: the shirt over the name, the two still side by side */
    @media (max-width: 720px) {
      :host {
        padding: 16px 12px;
      }
      .duel {
        gap: 8px;
        align-items: start;
      }
      .side,
      .side.r {
        flex-direction: column;
        gap: 8px;
        text-align: center;
      }
      .who,
      .r .who {
        justify-items: center;
      }
      .vs {
        padding-top: 32px;
      }
      sfl-shirt {
        zoom: 0.72;
      }
    }
  `,
  host: { 'data-theme': 'dark' },
  template: `
    <header>
      <h2>{{ title() }}</h2>
      <span class="k-small k-muted">{{ stage() }}</span>
      <ng-content select="[more]" />
    </header>
    <ng-content />
    @if (duel(); as d) {
      <ul
        class="duel"
        [attr.aria-label]="t().label"
      >
        @for (s of d.sides; track s.id; let i = $index) {
          @if (i) {
            <li
              class="vs"
              aria-hidden="true"
            >
              VS
            </li>
          }
          <li
            class="side"
            [class.r]="i"
          >
            <sfl-shirt
              [color]="color(null, i)"
              [number]="s.number"
              [captain]="true"
              [size]="128"
            />
            <div class="who">
              <span class="draft">{{ s.draft }}</span>
              <span class="name">
                <a [routerLink]="['/players', s.id] | sflPage">
                  <sfl-person-name
                    [of]="s.id"
                    [text]="s.name"
                  />
                </a>
              </span>
              <span class="record">
                @if (s.record) {
                  <b>{{ s.record }}</b>
                  {{ t().asCaptain }}
                } @else {
                  {{ t().firstGame }}
                }
              </span>
              @if (s.form) {
                <sfl-form-dots
                  [form]="s.form"
                  [injured]="s.formInjured"
                />
              }
            </div>
          </li>
        }
      </ul>
      <footer>
        <p>
          @if (d.meetings) {
            <b>
              <sfl-person-name
                [of]="d.sides[0].id"
                [text]="d.sides[0].name"
              />
              {{ d.meetings }}
              <sfl-person-name
                [of]="d.sides[1].id"
                [text]="d.sides[1].name"
              />
            </b>
            {{ t().thisSeason }} ·
          }
          {{ d.reason }}
        </p>
        @if (d.spare.length) {
          <div class="k-small">
            <p class="k-muted">{{ t().spare }}</p>
            <ul class="spare">
              @for (p of d.spare; track $index) {
                <li>
                  <sfl-person-name
                    [of]="p.firstId"
                    [text]="p.first"
                  />
                  –
                  <sfl-person-name
                    [of]="p.secondId"
                    [text]="p.second"
                  />
                  <span [textContent]="$last ? '' : ','"></span>
                </li>
              }
            </ul>
          </div>
        }
      </footer>
    }
  `,
})
export class CaptainsNextComponent {
  readonly title = input.required<string>();
  readonly stage = input('');
  readonly duel = input<NextDuel | null>(null);
  /** The colours of the next game are not known: by the place, as everywhere. */
  protected readonly color = teamColorVar;
  protected readonly t = CAPTAINS_NEXT_TEXTS;
}
