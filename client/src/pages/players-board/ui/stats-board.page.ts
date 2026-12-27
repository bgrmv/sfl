import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  PlayerChipComponent,
  PlayersService,
  PREVIOUS,
  RANGE,
  RatingCardComponent,
  PlaceShiftComponent,
  rankingRows,
  signed,
  type RatingSystem,
} from '@entities/player';
import type { StatsRangeDTO } from '@sfl/schemas';
import { nextSaturdayText } from '@shared/lib/dates/saturdays';
import { seasonLabel, type PlaceShift } from '@sfl/domain';
import { namedField, TableQuery, type Sort } from '@shared/lib/table-query';
import { PreferencesStore } from '@shared/store/preferences.store';
import { RatingSystemStore } from '@shared/store/rating-system.store';
import { AuthService } from '@shared/auth/auth.service';
import { FeatureService, isPageOn, KIT, steadyLoading } from '@shared/ui/kit';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import {
  activeFilters,
  apiRange,
  effectiveRole,
  filterToPick,
  pickToFilter,
  hasRoleFilter,
  effectiveSystem,
  hasPositionalScope,
  parseQuery,
  PERSONAL_PARAMS,
  personalDefaults,
  roundGroups,
  roundKey,
  roundLabel,
  roundOptions,
  seasonsUntil,
  toParams,
  withFrom,
  withScope,
  withSeason,
  withTo,
  withValues,
  type RoundOption,
  type Scope,
  type StatsQuery,
} from '../model/stats-query';
import { placeTrends, statsRows } from '../model/stats-rows';
import { StatsLeadersComponent } from './stats-leaders';
import { shareOf, StatsLinesComponent } from './stats-lines';
import { strengths, withStrength } from '../model/stats-strength';
import type { MetricKey } from '@shared/config/metric-catalog';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { numberText } from '@shared/i18n';
import { LEAGUE_TEXTS } from '@shared/i18n/league';
import { METRIC_TEXTS } from '@shared/i18n/metrics';
import { STATS_TEXTS } from '../i18n';

type Load =
  | { state: 'loading' }
  | { state: 'ok'; data: StatsRangeDTO }
  | { state: 'error' };

/** From the whole to the part: the career, then a season (owner 2026-12-22). */
const SCOPES: readonly Scope[] = ['career', 'season'];
const PAGE = 50;
/** A pause in typing before the search runs. */
export const SEARCH_DELAY_MS = 300;

const sameSort = (a: Sort | null, b: Sort | null) =>
  a?.key === b?.key && a?.dir === b?.dir;

/** The table with nobody left out. */
const WIDE = {
  from: null,
  to: null,
  min: 0,
  role: null,
  active: false,
  captains: false,
  q: '',
} as const;

/**
 * Statistics (S10.30, docs/specs/statistics.md, board «Players»): the ranking of a season or
 * the career, narrowed to the games «from … to …», in the old or the positional system.
 * Every choice is in the address; the numbers come from `GET /stats/players`.
 */
@Component({
  selector: 'sfl-stats-board-page',
  imports: [
    NgTemplateOutlet,
    PlayerChipComponent,
    PlaceShiftComponent,
    RatingCardComponent,
    RouterLink,
    StatsLeadersComponent,
    StatsLinesComponent,
    ...KIT,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [PlayersService],
  styles: `
    /* The filters: three rows with a title each — which games, how they count, whom to show */
    .filters {
      display: grid;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .zone {
      display: grid;
      grid-template-columns: 88px 1fr;
      align-items: center;
      gap: var(--sfl-gap);
      padding: 8px var(--sfl-pad-card);
    }
    .zone + .zone {
      border-top: 1px solid var(--sfl-border);
    }
    .zone-title {
      font-size: var(--sfl-fs-label);
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--sfl-gap) var(--sfl-gap-lg);
    }
    .inline {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: var(--sfl-fs-xs);
      font-weight: 600;
      color: var(--sfl-muted);
    }
    .filters .k-select,
    .filters .k-input {
      min-height: 32px;
      padding-block: 4px;
    }
    .games .k-select {
      max-width: 200px;
    }
    .min {
      width: 4.5em;
    }
    .search {
      flex: 1 1 220px;
    }
    .search .k-input {
      width: 100%;
    }
    .fixed {
      font-size: var(--sfl-fs-sm);
    }
    @media (max-width: 640px) {
      .zone {
        grid-template-columns: 1fr;
        gap: 8px;
      }
    }

    /* The rule of the system and the links to the rules, beside the switch */
    .rule {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    /* Drafts counted: a plain warning above the table, never mistaken for the ranking */
    .drafts-note {
      margin: 0;
      padding: 8px 12px;
      border: 1px dashed var(--sfl-accent);
      border-radius: var(--sfl-radius);
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-text);
    }
    .drafts-note b {
      color: var(--sfl-accent);
    }
    /* The links to the rules: quiet, above the filters, out of the sticky deck */
    .rules-links {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 4px 16px;
      margin-top: -8px;
      font-size: var(--sfl-fs-xs);
    }
    .rules-links a {
      color: var(--sfl-muted);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .rules-links a:hover,
    .rules-links a:focus-visible {
      color: var(--sfl-link);
    }
    .count {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px var(--sfl-gap);
    }
    .position {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    /* The captain: a yellow strip with a bold C along the right edge of the pinned columns */
    .cap {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: 16px;
      display: grid;
      place-items: center;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font: 800 var(--sfl-fs-label) / 1 var(--sfl-font-body);
      pointer-events: none;
    }
    /*
     * The points and the mark of the trend are two columns under one title: the points end and the
     * marks start on one line in every row, however wide the mark is (S10.176)
     */
    .board td.pts {
      padding-right: 0;
      text-align: right;
      white-space: nowrap;
    }
    .board td.mark {
      position: relative;
      min-width: 24px;
      padding-left: 4px;
      text-align: left;
      white-space: nowrap;
    }
    .mark sup {
      position: static;
      vertical-align: middle;
      line-height: 0;
    }
    .mark sfl-place-shift {
      position: relative;
      top: -8px;
    }

    /* The table: the place and the points read first, every number in the middle of its column */
    .board th.c,
    .board td.c {
      text-align: center;
    }
    .board td {
      padding-block: 10px;
    }
    .board .player {
      min-width: 160px;
      padding-left: 0;
      text-align: left;
      white-space: nowrap;
    }
    .rank {
      font: 700 18px var(--sfl-font-head);
    }
    .pts {
      font: 700 20px var(--sfl-font-head);
    }
    .top .pts {
      color: var(--sfl-accent);
    }
    .board tbody tr.first td {
      background: color-mix(in srgb, var(--sfl-accent) 7%, transparent);
    }
    /* NEW lies over the corner of the points and takes no width of the column (owner 2026-12-25) */
    .mark sfl-place-shift.new {
      position: absolute;
      top: 4px;
      left: -2px;
      line-height: 1.2;
    }
    /* The deck: the filters and the rules stay under the header of the site while the table scrolls */
    .deck {
      position: sticky;
      top: var(--sfl-shell-top, 0px);
      z-index: 5;
      display: grid;
      gap: 8px;
      padding-block: 8px;
      margin-block: -8px;
      background: var(--sfl-bg);
    }

    /*
     * The table fits the screen under the deck: its own scrollbars are always in sight, the
     * header row and the columns of the place, the picture and the captain stay while it
     * scrolls. The name goes under the picture, so the numbers get its width (S10.176).
     */
    .board-wrap {
      position: relative;
    }
    .board-box {
      max-height: calc(
        100dvh - var(--sfl-shell-top, 0px) - var(--sfl-shell-bottom, 0px) - var(
            --sfl-stats-deck,
            0px
          ) -
          16px
      );
      min-height: 320px;
      overflow: auto;
      overscroll-behavior-x: contain;
      /* A link reached by the keyboard stops beside the pinned cells, not under them */
      scroll-padding: 72px 0 0 140px;
    }
    .board-box:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    /* The whole head sticks: its two rows (Goals over the kinds) move as one */
    .board thead {
      position: sticky;
      top: 0;
      z-index: 2;
    }
    .board thead th {
      background: var(--sfl-surface);
    }
    .board thead th.group {
      padding-block: 6px 2px;
      border-bottom: 1px solid var(--sfl-border);
      letter-spacing: 0.08em;
    }
    .board thead tr.kinds th {
      padding-top: 4px;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .board thead tr.kinds th.kind-total {
      color: var(--sfl-text);
    }
    /* The kinds are the details of the total: quieter, the total keeps its weight */
    .board td.goal {
      color: var(--sfl-muted);
    }
    .board td.goal.kind-total {
      color: var(--sfl-text);
      font-weight: 700;
    }
    .board .pin {
      position: sticky;
      z-index: 1;
      background: var(--sfl-surface);
    }
    .board thead .pin {
      z-index: 3;
    }
    .board .pin-rank {
      left: 0;
      width: 56px;
      min-width: 56px;
    }
    .board .pin-photo {
      left: 56px;
      box-sizing: border-box;
      width: 64px;
      min-width: 64px;
      padding-inline: 12px 16px;
    }
    .board .pin-cap {
      left: 120px;
      box-sizing: border-box;
      width: 20px;
      min-width: 20px;
      padding: 0;
      box-shadow: inset -1px 0 0 var(--sfl-border);
    }
    .board tbody tr:hover .pin {
      background: var(--sfl-surface-2);
    }
    .board tbody tr.first .pin {
      background: color-mix(in srgb, var(--sfl-accent) 7%, var(--sfl-surface));
    }

    /* The shadows tell there is more to the side; the right one nudges a few times */
    .shade {
      position: absolute;
      top: 1px;
      bottom: 1px;
      width: 40px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1);
    }
    .shade-right {
      right: 1px;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      border-radius: 0 var(--sfl-radius) var(--sfl-radius) 0;
      background: linear-gradient(to left, var(--sfl-shade), transparent);
    }
    .board-box.edge-right ~ .shade-right {
      opacity: 1;
    }
    /* Scrolled: the pinned columns cast a shadow over the numbers going under it */
    .board-box.edge-left .pin-cap {
      box-shadow:
        inset -1px 0 0 var(--sfl-border),
        10px 0 12px -8px var(--sfl-shade);
    }
    .nudge {
      display: grid;
      place-items: center;
      width: 24px;
      height: 24px;
      margin-right: 6px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font: 700 var(--sfl-fs-body) var(--sfl-font-body);
      line-height: 1;
    }
    .board-box.edge-right ~ .shade-right .nudge {
      animation: nudge 1.2s cubic-bezier(0.77, 0, 0.175, 1) 3;
    }
    @keyframes nudge {
      50% {
        transform: translateX(4px);
        opacity: 0.6;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .board-box.edge-right ~ .shade-right .nudge {
        animation: none;
      }
    }

    /* A phone or a short screen: the deck scrolls away, the table still fits the screen */
    @media (max-width: 640px), (max-height: 720px) {
      .deck {
        position: static;
        margin-block: 0;
        padding-block: 0;
      }
      .board-box {
        max-height: calc(
          100dvh - var(--sfl-shell-top, 0px) - var(--sfl-shell-bottom, 0px) -
            16px
        );
      }
    }
    @media (max-width: 640px) {
      .board .player {
        min-width: 112px;
      }
    }

    /* One row of settings (S10.189): a list is a field, one of several is a frame */
    .settings {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .settings .k-select {
      width: auto;
      min-height: 38px;
      padding-block: 4px;
    }
    .more-filters {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 38px;
      margin-left: auto;
      padding: 0 14px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-sm) var(--sfl-font-body);
      cursor: pointer;
    }
    .more-filters b {
      min-width: 20px;
      padding: 0 5px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      line-height: 20px;
      text-align: center;
    }
    .filters[hidden] {
      display: none;
    }
    p.zone {
      margin: 0;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .chips button {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-height: 32px;
      padding: 0 12px;
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius-pill);
      background: transparent;
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .list-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px var(--sfl-gap);
    }
    .list-bar .search {
      max-width: 420px;
      margin-right: auto;
    }
    /* The points as a part of the points of the leader */
    .board td.pts {
      position: relative;
    }
    .board td.pts:has(.meter) {
      min-width: 72px;
    }
    .meter {
      position: absolute;
      inset: auto 0 6px 8px;
      height: 3px;
      background: var(--sfl-chip);
    }
    .meter i {
      display: block;
      height: 100%;
      background: var(--sfl-accent);
    }

    .more {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
  `,
  template: `
    <div class="k-page k-page--tight">
      <sfl-page-head
        [title]="t().statistics"
        [lead]="lead()"
      >
        @if (!leadersOn()) {
          <ng-container *ngTemplateOutlet="viewTpl" />
        } @else if (rulesOn()) {
          <ng-container *ngTemplateOutlet="rulesTpl" />
        }
      </sfl-page-head>

      @if (rulesOn() && !leadersOn()) {
        <ng-container *ngTemplateOutlet="rulesTpl" />
      }

      <div
        class="deck"
        sflHeightVar="--sfl-stats-deck"
      >
        @if (leadersOn()) {
          <section
            class="settings"
            [attr.aria-label]="t().settings"
          >
            <select
              class="k-select"
              [attr.aria-label]="t().season"
              data-testid="stats-period"
              (change)="pickPeriod($any($event.target).value)"
            >
              <option
                value="career"
                [selected]="q().scope === 'career'"
              >
                {{ l().allTime.name }}
              </option>
              @for (s of seasons; track s) {
                <option
                  [value]="s"
                  [selected]="q().scope === 'season' && s === q().season"
                >
                  {{ label(s) }}
                </option>
              }
            </select>
            @if (positional()) {
              <ng-container *ngTemplateOutlet="systemTpl" />
            }
            <ng-container *ngTemplateOutlet="numbersTpl" />
            <button
              class="more-filters"
              type="button"
              data-testid="stats-filters"
              aria-controls="stats-filters"
              [attr.aria-expanded]="open()"
              (click)="open.set(!open())"
            >
              <sfl-icon
                name="filter"
                [size]="16"
              />
              {{ t().filters }}
              @if (active().length; as n) {
                <b>{{ n }}</b>
              }
            </button>
          </section>
          <section
            id="stats-filters"
            class="filters"
            [attr.aria-label]="t().filters"
            [hidden]="!open()"
          >
            @if (open()) {
              <div class="zone">
                <span
                  class="zone-title"
                  id="more-games"
                >
                  {{ t().games }}
                </span>
                <div
                  class="controls"
                  role="group"
                  aria-labelledby="more-games"
                >
                  <ng-container *ngTemplateOutlet="rangeTpl" />
                  <ng-container *ngTemplateOutlet="draftsTpl" />
                  <ng-container *ngTemplateOutlet="minTpl" />
                </div>
              </div>
              <div class="zone">
                <span
                  class="zone-title"
                  id="more-players"
                >
                  {{ t().players }}
                </span>
                <div
                  class="controls"
                  role="group"
                  aria-labelledby="more-players"
                >
                  <ng-container *ngTemplateOutlet="whoTpl" />
                  <ng-container *ngTemplateOutlet="roleTpl" />
                </div>
              </div>
              <p class="zone rule">
                <span class="zone-title">{{ t().points }}</span>
                <span>
                  {{ systemRule() }}
                  @if (mixed(); as m) {
                    {{ t().mixed(m.positional, m.games) }}
                  }
                </span>
              </p>
            }
          </section>
          @if (active().length) {
            <ul
              class="chips"
              [attr.aria-label]="t().activeFilters"
            >
              @for (f of active(); track f.key) {
                <li>
                  <button
                    type="button"
                    [attr.aria-label]="t().off.remove(f.label)"
                    (click)="set(f.off)"
                  >
                    {{ f.label }}
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              }
            </ul>
          }
        } @else {
          <section
            class="filters"
            [attr.aria-label]="t().filters"
          >
            <div class="zone">
              <span
                class="zone-title"
                id="zone-system"
              >
                {{ t().system }}
              </span>
              <div
                class="controls"
                role="group"
                aria-labelledby="zone-system"
              >
                @if (positional()) {
                  <ng-container *ngTemplateOutlet="systemTpl" />
                } @else {
                  <span class="fixed">
                    <b>{{ l().systems.Ancient }}</b>
                  </span>
                }
                <span
                  class="rule"
                  data-testid="stats-rules"
                >
                  <sfl-info-tip [label]="t().aboutSystem[system()]">
                    {{ systemRule() }}
                    @if (!positional()) {
                      {{ t().fromSeason }}
                    }
                    @if (mixed(); as m) {
                      {{ t().mixed(m.positional, m.games) }}
                    }
                  </sfl-info-tip>
                </span>
              </div>
            </div>

            <div class="zone games">
              <span
                class="zone-title"
                id="zone-games"
              >
                {{ t().games }}
              </span>
              <div
                class="controls"
                role="group"
                aria-labelledby="zone-games"
              >
                <sfl-segmented
                  [label]="t().mode"
                  [labels]="t().scopes"
                  [options]="scopeOptions"
                  [value]="q().scope"
                  (changed)="go(withScope(q(), $any($event)))"
                />
                @if (q().scope === 'season') {
                  <label class="inline">
                    {{ t().season }}
                    <select
                      class="k-select"
                      (change)="go(withSeason(q(), +$any($event.target).value))"
                    >
                      @for (s of seasons; track s) {
                        <option
                          [value]="s"
                          [selected]="s === q().season"
                        >
                          {{ label(s) }}
                        </option>
                      }
                    </select>
                  </label>
                }
                <ng-container *ngTemplateOutlet="rangeTpl" />
                <ng-container *ngTemplateOutlet="draftsTpl" />
                <span class="count">
                  <ng-container *ngTemplateOutlet="numbersTpl" />
                  <sfl-info-tip [label]="t().aboutValues">
                    {{ t().valuesHint }}
                  </sfl-info-tip>
                  <ng-container *ngTemplateOutlet="minTpl" />
                </span>
              </div>
            </div>

            <div class="zone">
              <span
                class="zone-title"
                id="zone-players"
              >
                {{ t().players }}
              </span>
              <div
                class="controls"
                role="group"
                aria-labelledby="zone-players"
              >
                <ng-container *ngTemplateOutlet="searchTpl" />
                <ng-container *ngTemplateOutlet="whoTpl" />
                <ng-container *ngTemplateOutlet="roleTpl" />
              </div>
            </div>
          </section>
        }
      </div>

      @if (draftGames(); as n) {
        <p
          class="drafts-note"
          role="status"
          data-testid="drafts-note"
        >
          <b>{{ t().preview }}</b>
          {{ t().previewText(n) }}
        </p>
      }

      @if (leadersOn() && !loading() && !failed() && ranked().length) {
        <sfl-stats-leaders
          [rows]="ranked()"
          [trends]="trends()"
        />
        <div class="list-bar">
          <ng-container *ngTemplateOutlet="searchTpl" />
          <ng-container *ngTemplateOutlet="viewTpl" />
        </div>
      }

      @if (failed()) {
        <sfl-state
          kind="error"
          [title]="t().statsFailed"
          [text]="t().statsFailedText"
        />
      } @else if (loading()) {
        <sfl-state
          kind="loading"
          [title]="t().loadingStats"
          [rows]="8"
          [columns]="q().view === 'table' ? skeletonColumns() : []"
        />
      } @else if (!rows().length) {
        @if (narrowed()) {
          <sfl-state
            icon="search"
            [title]="t().noMatch"
            [text]="t().noFit"
          >
            <button
              sflBtn
              size="sm"
              type="button"
              (click)="set(WIDE)"
            >
              {{ t().showEveryone }}
            </button>
          </sfl-state>
        } @else {
          <sfl-state
            [title]="t().none"
            [text]="t().noneText(nextSaturday())"
          >
            @if (q().scope === 'season') {
              <button
                sflBtn
                size="sm"
                type="button"
                (click)="set({ scope: 'career' })"
              >
                {{ t().showAllTime }}
              </button>
            }
          </sfl-state>
        }
      } @else if (q().view === 'table') {
        <div class="board-wrap">
          <div
            class="k-scroll board-box"
            sflScrollEdges
            #edges="sflScrollEdges"
            tabindex="0"
            role="region"
            [attr.aria-label]="caption()"
          >
            <table class="k-table board">
              <caption class="k-visually-hidden">
                {{ caption() }}
              </caption>
              <thead>
                <tr>
                  <th
                    sflSortKey="rank"
                    [query]="tq"
                    rowspan="2"
                    class="c pin pin-rank"
                    [title]="t().columns.placeHint"
                  >
                    <sfl-icon
                      name="podium"
                      [size]="18"
                    />
                    <span class="k-visually-hidden">
                      {{ t().columns.place }}
                    </span>
                  </th>
                  <th
                    rowspan="2"
                    class="pin pin-photo"
                  >
                    <span class="k-visually-hidden">
                      {{ t().columns.picture }}
                    </span>
                  </th>
                  <th
                    sflSortKey="name"
                    [query]="tq"
                    rowspan="2"
                    class="player"
                  >
                    {{ t().columns.player }}
                  </th>
                  <th
                    rowspan="2"
                    class="pin pin-cap"
                  >
                    <span class="k-visually-hidden">{{ t().captain }}</span>
                  </th>
                  <th
                    class="c"
                    rowspan="2"
                  >
                    {{ m().form.short }}
                  </th>
                  <th
                    sflSortKey="days"
                    [query]="tq"
                    metric="games"
                    rowspan="2"
                    class="c"
                  >
                    {{ t().columns.games }}
                  </th>
                  <th
                    scope="colgroup"
                    class="c group"
                    [attr.colspan]="goalColumns().length"
                  >
                    {{ m().goals.short }}
                  </th>
                  @for (c of columns; track c.key) {
                    <th
                      [sflSortKey]="c.key"
                      [query]="tq"
                      [metric]="c.hint"
                      rowspan="2"
                      [attr.colspan]="c.key === 'pts' ? 2 : null"
                      class="c"
                    >
                      {{ name(c) }}
                    </th>
                  }
                  @if (strengthOn()) {
                    <th
                      scope="colgroup"
                      class="c group"
                      data-testid="strength-group"
                      [attr.colspan]="wholeCareer() ? 1 : 2"
                      [title]="t().columns.strengthHint"
                    >
                      {{ t().columns.strength }}
                    </th>
                  }
                </tr>
                <tr class="kinds">
                  @for (c of goalColumns(); track c.key) {
                    <th
                      [sflSortKey]="c.key"
                      [query]="tq"
                      [metric]="c.hint"
                      class="c"
                      [class.kind-total]="c.key === 'goals'"
                    >
                      {{ name(c) }}
                    </th>
                  }
                  @if (strengthOn()) {
                    @if (!wholeCareer()) {
                      <th
                        sflSortKey="str"
                        [query]="tq"
                        metric="strength"
                        class="c"
                        data-strength="period"
                        [title]="m().strength.name"
                      >
                        <sfl-icon
                          name="season"
                          [size]="16"
                        />
                        <span class="k-visually-hidden">{{ t().season }}</span>
                      </th>
                    }
                    <th
                      sflSortKey="strC"
                      [query]="tq"
                      metric="strengthCareer"
                      class="c"
                      data-strength="career"
                      [title]="m().strengthCareer.name"
                    >
                      <sfl-icon
                        name="career"
                        [size]="16"
                      />
                      <span class="k-visually-hidden">
                        {{ t().scopes.career }}
                      </span>
                    </th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (r of shown(); track r.id) {
                  <tr
                    [class.first]="r.rank === 1"
                    [class.top]="r.rank <= 3"
                  >
                    <td class="c rank pin pin-rank">{{ r.rank }}</td>
                    <td class="pin pin-photo">
                      <sfl-name-tip
                        [text]="r.no ? r.name + ' · № ' + r.no : r.name"
                        [off]="!edges.left()"
                      >
                        <sfl-avatar
                          [text]="r.ini"
                          [size]="36"
                          [src]="r.avatar"
                          [deceased]="r.deceased"
                        />
                      </sfl-name-tip>
                    </td>
                    <td class="player">
                      <sfl-player-chip
                        [picture]="false"
                        [playerId]="r.id"
                        [name]="r.name"
                        [number]="r.no"
                        [bold]="true"
                      >
                        @if (r.nickname) {
                          {{ r.no ? ' · ' : '' }}
                          {{ r.nickname }}
                        }
                      </sfl-player-chip>
                    </td>
                    <td class="pin pin-cap">
                      @if (r.isCaptain) {
                        <span
                          class="cap"
                          aria-hidden="true"
                        >
                          C
                        </span>
                        <span class="k-visually-hidden">{{ t().captain }}</span>
                      }
                    </td>
                    <td class="c">
                      <sfl-form-dots
                        [form]="r.form"
                        [injured]="r.formInjured"
                      />
                    </td>
                    <td class="c">{{ r.days }}</td>
                    @for (c of goalColumns(); track c.key) {
                      <td
                        class="c goal"
                        [class.kind-total]="c.key === 'goals'"
                      >
                        {{ num(r[c.key]) }}
                      </td>
                    }
                    <td class="c">{{ num(r.assists) }}</td>
                    <td class="c">{{ signed(r.pm) }}</td>
                    <td class="c">{{ signed(r.lr) }}</td>
                    <td class="c">{{ num(r.mvp) }}</td>
                    <td class="pts">
                      {{ num(r.pts) }}
                      @if (leadersOn()) {
                        <span
                          class="meter"
                          aria-hidden="true"
                        >
                          <i
                            [style.width.%]="share(r.pts, ranked()[0].pts)"
                          ></i>
                        </span>
                      }
                    </td>
                    <td class="mark">
                      <sup>
                        <sfl-place-shift [shift]="trends().get(r.id)" />
                      </sup>
                    </td>
                    @if (strengthOn()) {
                      @if (!wholeCareer()) {
                        <td
                          class="c"
                          data-strength="period"
                        >
                          {{ strength(r.str) }}
                        </td>
                      }
                      <td
                        class="c"
                        data-strength="career"
                      >
                        {{ strength(r.strC) }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <span
            class="shade shade-right"
            aria-hidden="true"
          >
            <span class="nudge">›</span>
          </span>
        </div>
      } @else if (leadersOn()) {
        <sfl-stats-lines
          [rows]="shown()"
          [most]="ranked()[0].pts"
          [trends]="trends()"
          [label]="caption()"
        />
      } @else {
        <div class="k-grid">
          @for (r of shown(); track r.id) {
            <sfl-rating-card
              [rank]="r.rank"
              [playerId]="r.id"
              [name]="r.name"
              [letters]="r.ini"
              [value]="num(r.pts)"
            >
              <div class="k-muted k-small">
                {{ r.no ? '№ ' + r.no + ' · ' : '' }}{{ l().games(r.days) }}
                @if (r.role) {
                  · {{ r.role }}
                }
                ·
                <sfl-place-shift [shift]="trends().get(r.id)" />
              </div>
              <sfl-form-dots
                [form]="r.form"
                [injured]="r.formInjured"
              />
              <div class="k-small">
                {{ m().goals.short }} {{ num(r.goals) }} ·
                {{ m().assists.short }} {{ num(r.assists) }} · +/−
                {{ signed(r.pm) }} · {{ m().balance.short }} {{ signed(r.lr) }}
              </div>
            </sfl-rating-card>
          }
        </div>
      }

      @if (!loading() && !failed() && rows().length) {
        <div class="more">
          <span class="k-muted k-small">
            {{ t().showing(shown().length, rows().length) }}
          </span>
          @if (shown().length < rows().length) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              (click)="more()"
            >
              {{ t().showMore }}
            </button>
          }
        </div>
      }
      <p class="k-hint">
        {{ t().tableHint }}
      </p>
    </div>

    <ng-template #rangeTpl>
      @if (options().length) {
        <label class="inline">
          {{ t().from }}
          <select
            class="k-select"
            data-testid="stats-from"
            (change)="pickFrom($any($event.target).value)"
          >
            <option
              value=""
              [selected]="!q().from"
            >
              {{ t().firstGame }}
            </option>
            <ng-container
              *ngTemplateOutlet="games; context: { $implicit: fromKey() }"
            />
          </select>
        </label>
        <label class="inline">
          {{ t().to }}
          <select
            class="k-select"
            data-testid="stats-to"
            (change)="pickTo($any($event.target).value)"
          >
            <option
              value=""
              [selected]="!q().to"
            >
              {{ t().lastGame }}
            </option>
            <ng-container
              *ngTemplateOutlet="games; context: { $implicit: toKey() }"
            />
          </select>
        </label>
        @if (q().from || q().to) {
          <button
            sflBtn
            variant="ghost"
            size="sm"
            type="button"
            (click)="set({ from: null, to: null })"
          >
            {{ t().allGames }}
          </button>
        }
      }
    </ng-template>

    <ng-template #draftsTpl>
      @if (canDrafts()) {
        <label
          class="k-check"
          data-testid="drafts"
        >
          <input
            type="checkbox"
            [checked]="q().drafts"
            (change)="set({ drafts: $any($event.target).checked })"
          />
          {{ t().drafts }}
          <sfl-info-tip [label]="t().aboutDrafts">
            {{ t().draftsHint }}
          </sfl-info-tip>
        </label>
      }
    </ng-template>

    <ng-template #minTpl>
      @if (q().values === 'game') {
        <label class="inline">
          {{ t().minGames }}
          <input
            class="k-input min"
            type="number"
            min="0"
            inputmode="numeric"
            [value]="q().min"
            (change)="pickMin($any($event.target).value)"
          />
          <sfl-info-tip [label]="t().aboutMin">
            {{ countHelp() }}
          </sfl-info-tip>
        </label>
      }
    </ng-template>

    <ng-template #roleTpl>
      @if (roleFilter()) {
        <span
          class="position"
          role="group"
          [attr.aria-label]="t().mainPosition"
        >
          <button
            sflBtn
            size="sm"
            type="button"
            [variant]="q().role ? 'ghost' : 'primary'"
            [attr.aria-pressed]="!q().role"
            (click)="set({ role: null })"
          >
            {{ t().all }}
          </button>
          <sfl-position-select
            [label]="t().mainPosition"
            [placeholder]="
              q().role === 'None' ? l().positions.none : t().position
            "
            [value]="pick().role"
            [detail]="pick().detail"
            (picked)="set({ role: toFilter($event) })"
          />
        </span>
      }
    </ng-template>

    <ng-template #searchTpl>
      <div class="search">
        <label
          class="k-visually-hidden"
          for="stats-q"
        >
          {{ t().search }}
        </label>
        <input
          id="stats-q"
          class="k-input"
          type="search"
          [placeholder]="t().searchHint"
          [value]="q().q"
          (input)="search($any($event.target).value)"
          (keydown.enter)="search($any($event.target).value, true)"
        />
      </div>
    </ng-template>

    <ng-template #whoTpl>
      <label class="k-check">
        <input
          type="checkbox"
          [checked]="q().active"
          (change)="set({ active: $any($event.target).checked })"
        />
        {{ t().activeOnly }}
      </label>
      <label class="k-check">
        <input
          type="checkbox"
          [checked]="q().captains"
          (change)="set({ captains: $any($event.target).checked })"
        />
        {{ t().captains }}
        <sfl-info-tip [label]="t().aboutCaptains">
          {{ t().captainsHint }}
        </sfl-info-tip>
      </label>
    </ng-template>

    <ng-template #numbersTpl>
      <sfl-segmented
        [label]="t().numbers"
        [labels]="t().values"
        [options]="valueOptions"
        [value]="q().values"
        (changed)="go(withValues(q(), $any($event)))"
      />
    </ng-template>

    <ng-template #viewTpl>
      <sfl-segmented
        [label]="t().view"
        [labels]="t().views"
        [options]="viewOptions"
        [icons]="viewIcons"
        [value]="q().view"
        (changed)="set({ view: $any($event) })"
      />
    </ng-template>

    <ng-template #rulesTpl>
      <nav
        class="rules-links"
        [attr.aria-label]="t().rules"
      >
        <a
          *sflPage="'/scoring'"
          routerLink="/scoring"
        >
          {{ t().howPoints }} →
        </a>
        <a
          *sflPage="'/rules'"
          routerLink="/rules"
        >
          {{ t().codex }} →
        </a>
      </nav>
    </ng-template>

    <ng-template #systemTpl>
      <sfl-segmented
        [label]="k().systems"
        [labels]="l().systems"
        [options]="systemOptions"
        [value]="system()"
        (changed)="pickSystem($any($event))"
      />
    </ng-template>

    <ng-template
      #games
      let-selected
    >
      @for (g of groups(); track g.season) {
        @if (q().scope === 'career') {
          <optgroup [label]="label(g.season)">
            @for (r of g.rounds; track key(r)) {
              <option
                [value]="key(r)"
                [selected]="key(r) === selected"
              >
                {{ gameLabel(r) }}
              </option>
            }
          </optgroup>
        } @else {
          @for (r of g.rounds; track key(r)) {
            <option
              [value]="key(r)"
              [selected]="key(r) === selected"
            >
              {{ gameLabel(r) }}
            </option>
          }
        }
      }
    </ng-template>
  `,
})
export class StatsBoardPageComponent {
  protected readonly t = STATS_TEXTS;
  protected readonly l = LEAGUE_TEXTS;
  protected readonly m = METRIC_TEXTS;
  protected readonly num = numberText;
  protected readonly k = KIT_TEXTS;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(PlayersService);
  private readonly ratingSystem = inject(RatingSystemStore);
  private readonly preferences = inject(PreferencesStore);
  private readonly features = inject(FeatureService);
  private readonly auth = inject(AuthService);
  /** Drafts are a preview for those who confirm games, as in the list of games. */
  protected readonly canDrafts = computed(() => this.auth.can('games.confirm'));
  private readonly today = new Date();
  /** The narrow screen the page was opened on: the list fits it, the table scrolls sideways. */
  private readonly phone = matchMedia('(max-width: 640px)').matches;
  /** One row of settings, the leaders and the short list (S10.189); off: the former page. */
  protected readonly leadersOn = computed(() =>
    this.features.isOn('FF_PUBLIC_STATS_LEADERS'),
  );
  protected readonly open = signal(false);
  protected readonly share = shareOf;

  protected readonly signed = signed;
  /** Two digits, as the points per game; no strength: a dash. */
  protected strength(value: number | null): string {
    return value === null
      ? '—'
      : numberText(value, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
  }
  protected readonly label = seasonLabel;
  protected readonly key = roundKey;
  protected readonly gameLabel = roundLabel;
  protected readonly withScope = withScope;
  protected readonly withSeason = withSeason;
  protected readonly withValues = withValues;
  protected readonly seasons = seasonsUntil(this.today);
  protected readonly scopeOptions = SCOPES;
  protected readonly viewOptions = ['table', 'cards'];
  protected readonly viewIcons = { table: 'view-table', cards: 'view-cards' };
  protected readonly systemOptions: RatingSystem[] = ['Ancient', 'Positional'];
  protected readonly valueOptions = ['total', 'game'];
  protected readonly rulesOn = computed(() =>
    ['/scoring', '/rules'].some(page => isPageOn(this.features, page)),
  );
  protected readonly strengthOn = computed(() =>
    this.features.isOn('FF_PUBLIC_STATS_STRENGTH'),
  );
  protected readonly skeletonColumns = computed(() => {
    const m = METRIC_TEXTS();
    const words = STATS_TEXTS().columns;
    return [
      '#:short',
      `${words.player}:person`,
      m.form.short,
      `${words.games}:num`,
      `${m.goals.short}:num`,
      `${m.footGoals.short}:num`,
      `${words.head}:num`,
      `${m.assists.short}:num`,
      '+/−:num',
      `${m.balance.short}:num`,
      'MVP:num',
      `${m.points.short}:num`,
    ];
  });
  /** The goals by kind under the group Goals: penalties and own goals from S26/27 only. */
  private readonly allGoalColumns = [
    { key: 'goals', hint: 'goals' },
    { key: 'foot', hint: 'footGoals' },
    { key: 'head', hint: 'headers' },
    { key: 'pen', hint: 'penalties' },
    { key: 'og', hint: 'ownGoals' },
  ] as const;
  protected readonly goalColumns = computed(() =>
    this.system() === 'Positional'
      ? this.allGoalColumns
      : this.allGoalColumns.filter(c => c.key !== 'pen' && c.key !== 'og'),
  );
  protected readonly columns = [
    { key: 'assists', hint: 'assists' },
    { key: 'pm', hint: 'plusMinus' },
    { key: 'lr', hint: 'balance' },
    { key: 'mvp', hint: 'mvp' },
    { key: 'pts', hint: 'points' },
  ] as const;
  /** The words of a column; under the group Goals the first is the sum, a header is short. */
  protected name({ key, hint }: { key: string; hint: MetricKey }): string {
    const words = this.t().columns;
    if (key === 'goals') return words.total;
    return key === 'head' ? words.head : this.m()[hint].short;
  }

  private readonly params = toSignal(this.route.queryParamMap, {
    requireSync: true,
  });
  /** What an empty address means for this person (S10.169). */
  private readonly own = computed(() =>
    personalDefaults(
      this.preferences.current(),
      this.ratingSystem.system(),
      this.today,
      this.phone && this.leadersOn() ? 'cards' : 'table',
    ),
  );
  protected readonly q = computed(() => {
    const p = this.params();
    return parseQuery(
      Object.fromEntries(p.keys.map(k => [k, p.get(k) ?? undefined])),
      this.today,
      this.own(),
    );
  });
  protected readonly positional = computed(() => hasPositionalScope(this.q()));
  protected readonly system = computed(() => effectiveSystem(this.q()));
  protected readonly roleFilter = computed(() => hasRoleFilter(this.q()));
  /** The position filter on the beach pitch of the wizard. */
  protected readonly pick = computed(() => filterToPick(this.q().role));
  protected readonly toFilter = pickToFilter;

  protected readonly active = computed(() =>
    activeFilters(this.q(), this.canDrafts()),
  );

  private readonly range = computed(() =>
    JSON.stringify(apiRange(this.q(), this.canDrafts())),
  );
  /** How many unpublished games the table counts: a preview, never the ranking. */
  protected readonly draftGames = computed(() => this.data()?.drafts ?? 0);
  private readonly load = toSignal(
    toObservable(this.range).pipe(
      switchMap(range =>
        this.service.range(JSON.parse(range)).pipe(
          map((data): Load => ({ state: 'ok', data })),
          catchError(() => of<Load>({ state: 'error' })),
          startWith<Load>({ state: 'loading' }),
        ),
      ),
    ),
    { initialValue: { state: 'loading' } as Load },
  );
  protected readonly loading = steadyLoading(
    computed(() => this.load().state === 'loading'),
  );
  protected readonly failed = computed(() => this.load().state === 'error');
  private readonly data = computed(() => {
    const l = this.load();
    return l.state === 'ok' ? l.data : null;
  });

  /** The games of the league stay while the next answer loads: the pickers do not blink. */
  private readonly rounds = signal<RoundOption[]>([]);
  protected readonly options = computed(() =>
    roundOptions(this.rounds(), this.q()),
  );
  protected readonly groups = computed(() => roundGroups(this.options()));
  protected readonly fromKey = computed(() => {
    const r = this.q().from;
    return r ? roundKey(r) : '';
  });
  protected readonly toKey = computed(() => {
    const r = this.q().to;
    return r ? roundKey(r) : '';
  });

  protected readonly tq = new TableQuery([
    namedField('name', 'text', () => STATS_TEXTS().columns.player),
    namedField('days', 'number', () => STATS_TEXTS().columns.games),
    namedField('goals', 'number', () => METRIC_TEXTS().goals.name),
    namedField('foot', 'number', () => METRIC_TEXTS().footGoals.name),
    namedField('head', 'number', () => METRIC_TEXTS().headers.name),
    namedField('pen', 'number', () => METRIC_TEXTS().penalties.name),
    namedField('og', 'number', () => METRIC_TEXTS().ownGoals.name),
    namedField('assists', 'number', () => METRIC_TEXTS().assists.name),
    namedField('pm', 'number', () => METRIC_TEXTS().plusMinus.short),
    namedField('lr', 'number', () => METRIC_TEXTS().balance.name),
    namedField('mvp', 'number', () => METRIC_TEXTS().mvp.name),
    namedField('pts', 'number', () => METRIC_TEXTS().points.name),
    namedField('rank', 'number', () => METRIC_TEXTS().place.name),
    namedField('str', 'number', () => METRIC_TEXTS().strength.name),
    namedField('strC', 'number', () => METRIC_TEXTS().strengthCareer.name),
  ]);

  private readonly ranking = computed(() =>
    rankingRows(this.data()?.players ?? [], RANGE, this.system()),
  );
  /** The players the filters leave, the search aside: the leaders and the last place. */
  protected readonly ranked = computed(() =>
    statsRows(this.ranking(), { ...this.q(), q: '' }),
  );
  /** The whole career without ends: the strength of the period is the career's. */
  protected readonly wholeCareer = computed(() => {
    const q = this.q();
    return q.scope === 'career' && !q.from && !q.to;
  });
  /** The career of everybody for the strength, asked only when the period is not the career. */
  private readonly careerLoad = toSignal(
    toObservable(
      computed(() =>
        this.strengthOn() && !this.wholeCareer()
          ? JSON.stringify(
              apiRange(
                { ...this.q(), scope: 'career', from: null, to: null },
                this.canDrafts(),
              ),
            )
          : '',
      ),
    ).pipe(
      switchMap(range =>
        range
          ? this.service.range(JSON.parse(range)).pipe(
              map(data => data.players),
              catchError(() => of(null)),
            )
          : of(null),
      ),
    ),
    { initialValue: null },
  );
  private readonly periodStrength = computed(() =>
    this.strengthOn() && !this.wholeCareer() ? strengths(this.ranking()) : null,
  );
  private readonly careerStrength = computed(() => {
    if (!this.strengthOn()) return null;
    if (this.wholeCareer()) return strengths(this.ranking());
    const players = this.careerLoad();
    return players
      ? strengths(rankingRows(players, RANGE, this.system()))
      : null;
  });
  /** What makes an empty table: a choice to undo, or no games yet (S10.167). */
  protected readonly WIDE = WIDE;
  protected readonly nextSaturday = computed(() =>
    nextSaturdayText(this.today),
  );
  protected readonly narrowed = computed(() => {
    const q = this.q();
    return (Object.keys(WIDE) as (keyof typeof WIDE)[]).some(
      key => q[key] !== WIDE[key],
    );
  });

  protected readonly rows = computed(() =>
    this.tq.apply(
      withStrength(
        statsRows(this.ranking(), this.q()),
        this.periodStrength(),
        this.careerStrength(),
      ),
    ),
  );
  protected readonly trends = computed((): Map<string, PlaceShift> => {
    const d = this.data();
    const before = d?.previous
      ? rankingRows(d.players, PREVIOUS, this.system())
      : null;
    return placeTrends(this.ranking(), before, this.q());
  });
  private readonly limit = signal(PAGE);
  protected readonly shown = computed(() => this.rows().slice(0, this.limit()));

  protected readonly mixed = computed(() => {
    const d = this.data();
    return this.system() === 'Positional' &&
      d &&
      d.positionalGames > 0 &&
      d.positionalGames < d.games
      ? { positional: d.positionalGames, games: d.games }
      : null;
  });
  protected readonly countHelp = computed(() =>
    this.q().min > 0 ? this.t().minHint(this.q().min) : this.t().minHintZero,
  );
  protected readonly systemRule = computed(() => this.t().rule[this.system()]);
  protected readonly lead = computed(() => {
    const d = this.data();
    const scope = this.describe();
    return d
      ? this.t().lead(
          this.l().players(this.ranked().length),
          this.l().games(d.games),
          scope,
        )
      : scope;
  });
  protected readonly caption = computed(() =>
    this.t().caption(this.l().systems[this.system()], this.describe()),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
    effect(() => {
      const d = this.data();
      if (d) untracked(() => this.rounds.set(d.rounds));
    });
    // The sort of the table lives in the address too
    effect(() => {
      const sort = this.q().sort;
      untracked(() => {
        if (!sameSort(this.tq.sort(), sort)) this.tq.sort.set(sort);
      });
    });
    effect(() => {
      const sort = this.tq.sort();
      untracked(() => {
        if (!sameSort(sort, this.q().sort)) this.go({ ...this.q(), sort });
      });
    });
    // Another choice starts from the first page
    effect(() => {
      this.q();
      untracked(() => this.limit.set(PAGE));
    });
    // What my preferences opened is written to the address, so a copied link says it too
    effect(() => {
      const params = this.params();
      const all = toParams(this.q(), this.today, this.own());
      const missing = PERSONAL_PARAMS.filter(k => all[k] && !params.has(k));
      if (!missing.length) return;
      untracked(
        () =>
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: Object.fromEntries(missing.map(k => [k, all[k]])),
            queryParamsHandling: 'merge',
            replaceUrl: true,
          }),
      );
    });
  }

  /** The system is the same on the other pages; a link that names one changes no choice. */
  protected pickSystem(system: RatingSystem) {
    this.set({ system });
    this.ratingSystem.choose(system);
  }

  protected set(patch: Partial<StatsQuery>) {
    this.go({ ...this.q(), ...patch });
  }

  /** All time or a season, one list instead of a switch and a list. */
  protected pickPeriod(value: string) {
    const q = this.q();
    this.go(
      value === 'career'
        ? withScope(q, 'career')
        : withSeason(withScope(q, 'season'), Number(value)),
    );
  }

  protected pickFrom(value: string) {
    const r = this.options().find(o => roundKey(o) === value);
    if (!value) this.set({ from: null });
    else if (r) this.go(withFrom(this.q(), r, this.options()));
  }

  protected pickTo(value: string) {
    const r = this.options().find(o => roundKey(o) === value);
    if (!value) this.set({ to: null });
    else if (r) this.go(withTo(this.q(), r, this.options()));
  }

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** The search waits for a pause in typing: one address and one table per word, not per letter. */
  protected search(value: string, now = false) {
    clearTimeout(this.searchTimer);
    const apply = () => {
      if (value.trim() !== this.q().q) this.set({ q: value });
    };
    if (now) apply();
    else this.searchTimer = setTimeout(apply, SEARCH_DELAY_MS);
  }

  protected pickMin(value: string) {
    this.set({ min: Math.max(0, Math.floor(Number(value)) || 0) });
  }

  protected more() {
    this.limit.update(n => n + PAGE);
  }

  protected go(next: StatsQuery) {
    const role = effectiveRole(next);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toParams({ ...next, role }, this.today, this.own()),
    });
    if (next.scope === 'season' && next.season !== this.q().season)
      this.preferences.opened(next.season);
  }

  private describe(): string {
    const q = this.q();
    const name =
      q.scope === 'career' ? this.l().allTime.inline : seasonLabel(q.season);
    if (!q.from && !q.to) return name;
    const find = (key: string) => this.options().find(o => roundKey(o) === key);
    const from = q.from ? find(roundKey(q.from)) : this.options()[0];
    const to = q.to ? find(roundKey(q.to)) : this.options().at(-1);
    const game = (r: RoundOption | undefined) =>
      r
        ? this.t().gameOf(
            r.number,
            q.scope === 'career' ? seasonLabel(r.season) : '',
          )
        : '…';
    return `${name}, ${game(from)} – ${game(to)}`;
  }
}
