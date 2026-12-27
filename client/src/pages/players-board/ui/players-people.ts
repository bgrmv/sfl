import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { KIT } from '@shared/ui/kit';
import type { PeopleSection } from '../model/people';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { STATS_TEXTS } from '../i18n';

/** A section opens with this many people: one row on a wide screen. */
const FIRST = 6;

/**
 * The people of the league by position (S10.198): the photo or two letters, the name, the number,
 * three sums and the form. The whole card opens the page of the player.
 */
@Component({
  selector: 'sfl-players-people',
  imports: [RouterLink, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 28px;
    }
    header {
      display: flex;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 12px;
    }
    h2 {
      margin: 0;
    }
    ul {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      color: var(--sfl-text);
      text-decoration: none;
    }
    a[href]:hover {
      border-color: var(--sfl-accent);
    }
    .picture {
      position: relative;
      display: flex;
    }
    .picture sfl-avatar {
      width: 100% !important;
      height: 132px !important;
      font-size: 46px !important;
      border-radius: 0;
    }
    /* The card cuts what stands out of the picture */
    .picture {
      --sfl-avatar-mark: 8px;
    }
    .mark {
      position: absolute;
      top: 8px;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: var(--sfl-fs-xs);
      font-weight: 700;
    }
    .number {
      left: 8px;
      background: var(--sfl-bg);
      color: var(--sfl-text);
    }
    .captain {
      right: 8px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    .body {
      display: grid;
      gap: 8px;
      align-content: start;
      padding: 12px;
    }
    .name {
      font: 600 19px/1.2 var(--sfl-font-head);
      overflow-wrap: anywhere;
    }
    /* A long word goes to the next line, it is not cut by the edge of the card */
    .sums {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 14px;
    }
    .sums span {
      display: grid;
      white-space: nowrap;
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .sums b {
      font: 600 18px/1.2 var(--sfl-font-head);
      color: var(--sfl-text);
    }
    p {
      margin: 12px 0 0;
    }
    @media (max-width: 720px) {
      ul {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .picture sfl-avatar {
        height: 104px !important;
        font-size: 36px !important;
      }
      .body {
        padding: 10px;
      }
      .sums {
        gap: 6px 10px;
      }
    }
  `,
  template: `
    @for (s of shown(); track s.key) {
      <section [attr.aria-labelledby]="'people-' + s.key">
        <header>
          <h2 [id]="'people-' + s.key">{{ t().sections[s.key].name }}</h2>
          <span class="k-muted k-small">
            {{ l().players(s.total) }}
          </span>
        </header>
        <ul>
          @for (p of s.people; track p.id) {
            <li>
              <a [routerLink]="['/players', p.id] | sflPage">
                <span class="picture">
                  <sfl-avatar
                    [text]="p.ini"
                    [size]="180"
                    [src]="p.avatar"
                    [deceased]="!!p.deceased"
                  />
                  @if (p.no) {
                    <span class="mark number">№ {{ p.no }}</span>
                  }
                  @if (p.isCaptain) {
                    <span
                      class="mark captain"
                      [title]="t().captain"
                    >
                      C
                      <span class="k-visually-hidden">{{ t().captain }}</span>
                    </span>
                  }
                </span>
                <span class="body">
                  <span>
                    <span class="name">
                      <sfl-person-name
                        [of]="p.id"
                        [text]="p.name"
                      />
                    </span>
                    @if (p.nickname) {
                      <span class="k-muted k-small nickname">
                        <br />
                        {{ p.nickname }}
                      </span>
                    }
                  </span>
                  <span class="sums">
                    <span>
                      <b>{{ p.days }}</b>
                      {{ t().words.games(p.days) }}
                    </span>
                    <span>
                      <b>{{ p.goals }}</b>
                      {{ t().words.goals(p.goals) }}
                    </span>
                    <span>
                      <b>{{ p.assists }}</b>
                      {{ t().words.assists(p.assists) }}
                    </span>
                  </span>
                  <sfl-form-dots
                    [form]="p.form"
                    [injured]="p.formInjured"
                  />
                </span>
              </a>
            </li>
          }
        </ul>
        @if (s.total > s.people.length) {
          <p>
            <button
              sflBtn
              variant="ghost"
              size="sm"
              type="button"
              (click)="open.set([...open(), s.key])"
            >
              {{ t().sections[s.key].all(s.total) }}
            </button>
          </p>
        }
      </section>
    }
  `,
})
export class PlayersPeopleComponent {
  readonly sections = input.required<readonly PeopleSection[]>();
  /** Everybody at once: the reader looks for someone or chose a position. */
  readonly all = input(false);
  protected readonly t = STATS_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  /** The sections opened by the reader. */
  protected readonly open = signal<readonly string[]>([]);
  protected readonly shown = computed(() =>
    this.sections().map(s => ({
      ...s,
      total: s.people.length,
      people:
        this.all() || this.open().includes(s.key)
          ? s.people
          : s.people.slice(0, FIRST),
    })),
  );
}
