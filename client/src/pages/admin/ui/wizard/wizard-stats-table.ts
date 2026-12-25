import { MVP_MEDAL_NAMES, MVP_PLACES, type MvpPlace } from '@sfl/schemas';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { KIT, type IconOption } from '@shared/ui/kit';
import { INJURY_CHOICES, type InjuryChoice } from '@features/game-edit';
import type { TPlayerStatisticFinal } from '@entities/game';
import { WizardState } from '../../model/wizard.state';
import { WizardTodoFlagComponent } from './wizard-todo-flag';

/**
 * The table of the players of the game (board Stats): one block per team, the captain first.
 * On the statistics step every number has − and +; on the review it is read only.
 */
const OLD_MVP = 'old';
const MEDAL_COLORS: Record<MvpPlace, string> = {
  1: 'var(--sfl-gold)',
  2: 'var(--sfl-silver)',
  3: 'var(--sfl-bronze)',
};

/** The outcome of a game for a player in words (GLOSSARY «Исход»). */
const OUTCOME_WORDS: Record<string, string> = {
  W: 'won',
  D: 'draw',
  L: 'lost',
  I: 'injured',
  '?': 'unknown',
};

@Component({
  selector: 'sfl-wizard-stats-table',
  imports: [WizardTodoFlagComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    /* The table grows down with the page. Only where it cannot fit beside the admin menu does it
       scroll sideways; the position menu is in an overlay, so the scroll box does not clip it. */
    @media (max-width: 1199px) {
      .wz-scroll {
        overflow-x: auto;
      }
    }
    /* The floating note takes its 336px of the page (S10.40) */
    @media (max-width: 1535px) {
      :host-context([data-note-docked]) .wz-scroll {
        overflow-x: auto;
      }
    }
    .wz-stats {
      table-layout: fixed;
      min-width: 1000px;
    }
    .wz-stats .c-player {
      width: 20%;
    }
    /* A position for each half in a column of its own (owner 2026-12-21) */
    .wz-stats .c-half {
      width: 140px;
    }
    .wz-stats .c-injury {
      width: 76px;
    }
    /* MVP medals from S26/27 (S10.101): the medal in its colour */
    .wz-medal.m1 {
      color: var(--sfl-gold);
    }
    .wz-medal.m2 {
      color: var(--sfl-silver);
    }
    .wz-medal.m3 {
      color: var(--sfl-bronze);
    }
    .wz-stats .c-mvp {
      width: 76px;
    }
    .wz-stats th,
    .wz-stats td {
      text-align: center;
      vertical-align: middle;
    }
    .wz-stats th.c-player,
    .wz-stats .wz-name {
      text-align: left;
    }
    .wz-stats td {
      padding: 8px 4px;
    }
    .wz-stats td.c-half {
      padding-inline: 4px;
    }
    .wz-half-off {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-sm);
    }
    .wz-stats td.c-half sfl-position-badge {
      display: flex;
      justify-content: center;
    }
    .wz-injured {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      color: var(--sfl-neg);
      font-weight: 700;
    }
    .wz-stats col.g-goals {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-accent) 5%, transparent);
    }
    .wz-stats col.g-assist {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-sea) 55%, transparent);
    }
    .wz-stats col.g-own {
      background:
        repeating-linear-gradient(
          135deg,
          transparent 0 3px,
          rgb(0 0 0 / 9%) 3px 4px
        ),
        color-mix(in srgb, var(--sfl-neg) 14%, transparent);
    }
    .wz-stats th.g-own {
      color: var(--sfl-neg);
    }
    .wz-groups th {
      border-bottom: 0;
      font-size: var(--sfl-fs-label);
      white-space: normal;
      line-height: 1.2;
    }
    .wz-groups th.g-title {
      color: var(--sfl-accent);
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding-bottom: 2px;
    }
    .wz-stats thead th {
      vertical-align: bottom;
    }
    .wz-stats thead sfl-icon {
      display: block;
      margin: 0 auto 2px;
    }
    .wz-col-label {
      display: block;
      font-size: var(--sfl-fs-label);
      font-weight: 500;
      line-height: 1.2;
      text-transform: none;
      letter-spacing: 0;
    }
    .wz-kinds th {
      padding-top: 0;
      color: var(--sfl-accent);
    }
    .wz-stats th.g-assist {
      color: var(--sfl-text);
    }
    .wz-team-row th {
      padding: 8px 12px;
      text-align: left;
      color: var(--team);
      border-left: 4px solid var(--team);
      background: var(--sfl-surface-2);
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
    }
    .wz-team-rows td:first-child {
      border-left: 4px solid color-mix(in srgb, var(--team) 45%, transparent);
      padding-left: 12px;
    }
    tr.wz-bad td:first-child {
      border-left-style: dashed;
    }
    .wz-name {
      display: flex;
      gap: 8px;
      align-items: center;
      min-width: 0;
    }
    .wz-name sfl-icon {
      color: var(--team);
    }
    .wz-no {
      flex: 0 0 24px;
      color: var(--sfl-muted);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .wz-nick {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wz-dual {
      flex: none;
      padding: 0 6px;
      border: 1px solid var(--sfl-chip);
      border-radius: var(--sfl-radius-pill);
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .wz-step {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    .wz-step button {
      width: 28px;
      height: 32px;
      border: 0;
      background: none;
      color: var(--sfl-text);
      font: 700 var(--sfl-fs-body) var(--sfl-font-body);
      cursor: pointer;
    }
    .wz-step button:hover:not(:disabled) {
      background: var(--sfl-chip);
    }
    .wz-step button:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: -2px;
    }
    .wz-step button:disabled {
      color: var(--sfl-muted);
      opacity: 0.4;
      cursor: not-allowed;
    }
    .wz-step output,
    .wz-val {
      min-width: 22px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      color: var(--sfl-muted);
    }
    .wz-step output.on,
    .wz-val.on {
      color: var(--sfl-text);
    }
    .g-own .wz-step output.on,
    .g-own .wz-val.on {
      color: var(--sfl-neg);
    }
    /* Points of the review: the row, the team and the game (GLOSSARY: Очки игрока) */
    .wz-stats .c-points {
      width: 84px;
    }
    .wz-pts {
      font: 700 var(--sfl-fs-body) var(--sfl-font-body);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-accent);
    }
    .wz-pts-bonus {
      display: block;
      font-size: var(--sfl-fs-label);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-muted);
    }
    .wz-total th,
    .wz-total td {
      border-top: 1px solid var(--sfl-border);
      background: var(--sfl-surface-2);
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }
    .wz-total th {
      text-align: left;
      padding-left: 12px;
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-game-total th,
    .wz-game-total td {
      border-top: 2px solid var(--sfl-accent);
    }
  `,
  template: `
    <div class="wz-scroll">
      <table
        class="k-table wz-stats"
        [class.wz-readonly]="readonly()"
        [attr.aria-label]="
          readonly() ? 'Final statistics of the players' : 'Players of the game'
        "
      >
        <colgroup>
          <col class="c-player" />
          @if (w.hasPositions()) {
            <col
              span="2"
              class="c-half"
            />
          }
          @if (w.byHalves()) {
            <col class="c-injury" />
          }
          <col
            span="3"
            class="g-goals"
          />
          <col class="g-assist" />
          <col class="g-own" />
          <col class="c-mvp" />
          @if (readonly()) {
            <col class="c-points" />
          }
        </colgroup>
        <thead>
          <tr class="wz-groups">
            <th
              rowspan="2"
              scope="col"
              class="c-player"
            >
              Player
            </th>
            <!-- Positions exist from S26/27 only (S10.127) -->
            @if (w.hasPositions()) {
              <th
                scope="colgroup"
                colspan="2"
                [attr.rowspan]="w.byHalves() ? null : 2"
                title="Position"
              >
                <sfl-icon
                  name="position"
                  [size]="18"
                />
                <span class="wz-col-label">Position</span>
              </th>
            }
            @if (w.byHalves()) {
              <th
                rowspan="2"
                scope="col"
                class="c-injury"
                title="Injured in a half"
              >
                <sfl-icon
                  name="injury"
                  [size]="18"
                />
                <span class="wz-col-label">Injury</span>
              </th>
            }
            <th
              colspan="3"
              scope="colgroup"
              class="g-goals g-title"
            >
              Goals to the rivals
            </th>
            <th
              rowspan="2"
              scope="col"
              class="g-assist"
              title="Assists"
            >
              <sfl-icon
                name="assist"
                [size]="18"
              />
              <span class="wz-col-label">Assists</span>
            </th>
            <th
              rowspan="2"
              scope="col"
              class="g-own"
              title="Goals into the own net"
            >
              <sfl-icon
                name="own-goal"
                [size]="18"
              />
              <span class="wz-col-label">Own goal</span>
            </th>
            <th
              rowspan="2"
              scope="col"
              title="MVP"
            >
              <sfl-icon
                name="mvp"
                [size]="18"
              />
              <span class="wz-col-label">MVP</span>
            </th>
            @if (readonly()) {
              <th
                rowspan="2"
                scope="col"
                class="c-points"
                [title]="pointsTip()"
              >
                <span class="wz-col-label">Points</span>
                <sfl-metric-hint metric="points" />
              </th>
            }
          </tr>
          <tr class="wz-kinds">
            @if (w.byHalves()) {
              @for (no of halfNumbers; track no) {
                <th
                  scope="col"
                  class="c-half"
                >
                  <span class="wz-col-label">{{ halfName(no) }} half</span>
                </th>
              }
            }
            @for (f of w.fields; track f.key) {
              @if (f.group === 'g-goals') {
                <th
                  scope="col"
                  [class]="f.group"
                  [attr.title]="f.label"
                >
                  <sfl-icon
                    [name]="f.icon"
                    [size]="18"
                  />
                  <span class="wz-col-label">{{ f.short }}</span>
                  <span class="k-visually-hidden">{{ f.label }}</span>
                </th>
              }
            }
          </tr>
        </thead>
        @for (team of w.teams(); track team.id; let ti = $index) {
          <tbody
            class="wz-team-rows"
            [style.--team]="w.teamColor(team.id)"
          >
            <tr class="wz-team-row">
              <th
                [attr.colspan]="columns()"
                scope="rowgroup"
              >
                {{ w.teamName(team.id) }} ·
                {{ w.rowsOf(team.id).length }} players ·
                {{ w.summary().sides[ti]?.goals ?? 0 }} goals
              </th>
            </tr>
            @for (r of w.orderedRowsOf(team.id); track r.id) {
              <tr [class.wz-bad]="w.missesPosition(r)">
                <td>
                  <div class="wz-name">
                    <span class="wz-no">{{ r.playerData.number ?? '' }}</span>
                    @if (r.isCaptain) {
                      <sfl-icon
                        name="captain"
                        [size]="14"
                      />
                    }
                    @let who = w.person(r);
                    <span class="wz-nick">
                      <sfl-person-name
                        [name]="who.name"
                        [nickname]="who.nickname"
                        [surname]="who.surname"
                      >
                        {{ r.playerData.nickname }}
                      </sfl-person-name>
                    </span>
                    @if (r.isDual) {
                      <span
                        class="wz-dual"
                        title="Transfer · switched at half-time: the 1st half for one team, the 2nd for the other"
                      >
                        transfer
                      </span>
                    }
                    @if (r.isCaptain) {
                      <span class="k-visually-hidden">(captain)</span>
                    }
                    <sfl-wizard-todo-flag
                      [playerId]="r.playerId"
                      [name]="r.playerData.nickname"
                    />
                  </div>
                </td>
                @if (w.hasPositions()) {
                  @if (!w.byHalves() && !r.isDual) {
                    <td
                      colspan="2"
                      class="c-half"
                    >
                      @if (readonly()) {
                        <sfl-position-badge
                          [role]="r.position"
                          [detail]="r.positionDetail"
                          team="var(--team)"
                        />
                      } @else {
                        <sfl-position-select
                          [fill]="true"
                          [bottomInset]="overToolbar"
                          [label]="'Position of ' + r.playerData.nickname"
                          [invalid]="w.missesPosition(r)"
                          [value]="r.position ?? ''"
                          [detail]="r.positionDetail ?? ''"
                          (picked)="
                            w.store.changePosition(
                              r,
                              $any($event.role),
                              $any($event.detail) || null
                            )
                          "
                        />
                      }
                    </td>
                  } @else {
                    <!-- From S26/27 a position for each half (S10.107): the 2nd follows the 1st while it has none -->
                    @let hv = w.halvesOfRow(r);
                    @for (no of halfNumbers; track no) {
                      @let h = hv[no - 1];
                      <td class="c-half">
                        @if (!h) {
                          <span class="wz-half-off">Not played</span>
                        } @else if (readonly()) {
                          <sfl-position-badge
                            [role]="h.position"
                            [detail]="h.positionDetail"
                            team="var(--team)"
                          />
                        } @else {
                          <sfl-position-select
                            [fill]="true"
                            [bottomInset]="overToolbar"
                            [label]="
                              'Position of ' +
                              r.playerData.nickname +
                              ' in the ' +
                              halfName(no) +
                              ' half'
                            "
                            [invalid]="!h.position"
                            [value]="h.position ?? ''"
                            [detail]="h.positionDetail ?? ''"
                            (picked)="
                              w.changeHalf(
                                r,
                                no,
                                $any($event.role),
                                $any($event.detail) || null
                              )
                            "
                          />
                        }
                      </td>
                    }
                  }
                }
                @if (w.byHalves()) {
                  <!-- The injury (S10.104): none, the 1st or the 2nd half -->
                  <td class="c-injury">
                    @if (readonly()) {
                      @if (w.injuryOfRow(r) !== 'none') {
                        <span
                          class="wz-injured"
                          [title]="injuryLabel(w.injuryOfRow(r))"
                        >
                          <sfl-icon
                            name="injury"
                            [size]="18"
                          />
                          {{ injuryShort(w.injuryOfRow(r)) }}
                          <span class="k-visually-hidden">
                            {{ injuryLabel(w.injuryOfRow(r)) }}
                          </span>
                        </span>
                      }
                    } @else if (!w.isSecondHalfRow(r)) {
                      <sfl-icon-select
                        [options]="injuryOptions"
                        [value]="w.injuryOfRow(r)"
                        [label]="'Injury of ' + r.playerData.nickname"
                        (picked)="w.setInjury(r, $any($event))"
                      />
                    }
                  </td>
                }
                @for (f of w.fields; track f.key) {
                  <td [class]="f.group">
                    @if (readonly()) {
                      <span
                        class="wz-val"
                        [class.on]="!!r[f.key]"
                      >
                        {{ r[f.key] ?? 0 }}
                      </span>
                    } @else {
                      <span class="wz-step">
                        <button
                          type="button"
                          [disabled]="!r[f.key]"
                          [attr.aria-label]="
                            'Remove one ' +
                            f.one +
                            ' for ' +
                            r.playerData.nickname
                          "
                          (click)="w.stepStat(r, f.key, -1)"
                        >
                          −
                        </button>
                        <output
                          [class.on]="!!r[f.key]"
                          [attr.aria-label]="
                            f.label + ' of ' + r.playerData.nickname
                          "
                        >
                          {{ r[f.key] ?? 0 }}
                        </output>
                        <button
                          type="button"
                          [attr.aria-label]="
                            'Add one ' + f.one + ' for ' + r.playerData.nickname
                          "
                          (click)="w.stepStat(r, f.key, 1)"
                        >
                          +
                        </button>
                      </span>
                    }
                  </td>
                }
                <td>
                  @if (w.medals()) {
                    @if (readonly()) {
                      @if (r.mvpPlace; as place) {
                        <sfl-icon
                          [class]="'wz-medal m' + place"
                          [name]="'medal-' + place"
                          [size]="20"
                        />
                        <span class="k-visually-hidden">
                          {{ w.medalNames[place] }} MVP
                        </span>
                      } @else if (r.isMVP) {
                        <!-- An MVP saved before the medals in a game of S26/27 -->
                        <sfl-icon
                          name="mvp"
                          [size]="16"
                        />
                        <span class="k-visually-hidden">
                          MVP without a medal
                        </span>
                      }
                    } @else {
                      <sfl-icon-select
                        [options]="
                          r.isMVP && !r.mvpPlace ? medalsWithOld : medals
                        "
                        [value]="medalOf(r)"
                        [label]="'MVP medal of ' + r.playerData.nickname"
                        [hint]="w.mvpHints().get(r.playerId) ?? ''"
                        (picked)="pickMedal(r, $event)"
                      />
                    }
                  } @else if (readonly()) {
                    @if (r.isMVP) {
                      <sfl-icon
                        name="mvp"
                        [size]="16"
                      />
                      <span class="k-visually-hidden">MVP</span>
                    }
                  } @else {
                    <input
                      class="k-box"
                      type="checkbox"
                      [checked]="r.isMVP"
                      [title]="
                        w.mvpHints().get(r.playerId) ?? 'Tick to make MVP'
                      "
                      [attr.aria-label]="'MVP ' + r.playerData.nickname"
                      (change)="w.tickMvp(r)"
                    />
                  }
                </td>
                @if (readonly()) {
                  @let p = w.points().rows.get(r.id);
                  <td
                    class="c-points"
                    data-points
                    [attr.title]="breakdownText(r)"
                  >
                    <span class="wz-pts">{{ p?.points ?? 0 }}</span>
                    @if (w.points().positional) {
                      <span class="wz-pts-bonus">
                        {{ p?.base ?? 0 }} · {{ signed(p?.bonus ?? 0) }}
                      </span>
                    }
                    <span class="k-visually-hidden">
                      {{ breakdownText(r) }}
                    </span>
                  </td>
                }
              </tr>
            }
            @if (readonly()) {
              @let t = w.points().teams.get(team.id);
              <tr
                class="wz-total"
                data-team-total
              >
                <th
                  scope="row"
                  [attr.colspan]="w.byHalves() ? 4 : 1"
                >
                  Team total
                </th>
                @for (f of w.fields; track f.key) {
                  <td [class]="f.group">{{ t?.[f.key] ?? 0 }}</td>
                }
                <td></td>
                <td class="c-points">
                  <span class="wz-pts">{{ t?.['points'] ?? 0 }}</span>
                </td>
              </tr>
            }
          </tbody>
        }
        @if (readonly()) {
          <tfoot>
            <tr
              class="wz-total wz-game-total"
              data-game-total
            >
              <th
                scope="row"
                [attr.colspan]="columns() - 1"
              >
                Game total · {{ w.system() }}
              </th>
              <td class="c-points">
                <span class="wz-pts">{{ w.points().game }}</span>
              </td>
            </tr>
          </tfoot>
        }
      </table>
    </div>
  `,
})
export class WizardStatsTableComponent {
  protected readonly halfNumbers = [1, 2] as const;
  protected readonly injuryOptions: IconOption[] = INJURY_CHOICES.map(c => ({
    value: c.value,
    label: c.label,
    short: c.short,
    icon: c.value === 'none' ? undefined : 'injury',
    color: c.value === 'none' ? undefined : 'var(--sfl-neg)',
  }));
  /** MVP from S26/27: no medal, gold, silver or bronze (S10.101). */
  protected readonly medals: IconOption[] = [
    { value: '', label: 'No MVP', short: '—' },
    ...MVP_PLACES.map(place => ({
      value: String(place),
      label: `${MVP_MEDAL_NAMES[place]} MVP`,
      icon: `medal-${place}`,
      color: MEDAL_COLORS[place],
    })),
  ];
  /** An MVP saved before the medals: shown, to be given a medal or taken back. */
  protected readonly medalsWithOld: IconOption[] = [
    this.medals[0],
    { value: OLD_MVP, label: 'MVP without a medal', icon: 'mvp' },
    ...this.medals.slice(1),
  ];
  protected medalOf(row: TPlayerStatisticFinal) {
    if (row.mvpPlace) return String(row.mvpPlace);
    return row.isMVP ? OLD_MVP : '';
  }
  protected pickMedal(row: TPlayerStatisticFinal, value: string) {
    if (value === OLD_MVP) return;
    this.w.store.setMvpPlace(row, value ? (Number(value) as MvpPlace) : null);
  }
  protected halfName(no: 1 | 2) {
    return no === 1 ? '1st' : '2nd';
  }
  /** The columns of the table: the positions and the injury from S26/27, the points on the review. */
  protected readonly columns = computed(
    () =>
      7 +
      (this.w.hasPositions() ? 2 : 0) +
      (this.w.byHalves() ? 1 : 0) +
      (this.readonly() ? 1 : 0),
  );
  /**
   * What the points of the row are made of, line by line (docs/specs/halves.md, «Прозрачность
   * очков»): the same lines the domain sums, in the chosen system.
   */
  protected breakdownText(row: TPlayerStatisticFinal) {
    const b = this.w.breakdownOf(row.playerId);
    const system = this.w.points().positional ? b.positional : b.ancient;
    const parts = system.lines
      .filter(
        l => l.kind === 'goals' || l.kind === 'game' || l.teamId === row.teamId,
      )
      .map(l => {
        if (l.kind === 'goals')
          return `Goals and assists ${this.signed(l.points)}`;
        if (l.kind === 'game')
          return `${l.role ?? 'No position'} · ${l.result ?? 'no result'} ${this.signed(l.points)}`;
        const result =
          l.outcome === 'injured'
            ? 'injured'
            : `${l.outcome}${l.score ? ` ${l.score.join(':')}` : ''}`;
        return `${l.half === 1 ? '1st' : '2nd'} half · ${l.role ?? 'no position'} · ${result} ${this.signed(l.points)}`;
      });
    return [
      ...parts,
      `Plus-minus ${this.signed(system.plusMinus)}`,
      `Balance ${this.signed(system.lastResult)}`,
      `Outcome ${OUTCOME_WORDS[system.outcome] ?? system.outcome}`,
      // A half without its score counts 0, it is not guessed (S10.114)
      ...(b.unknownHalves
        ? [
            this.w.byHalves()
              ? 'Some half has no score yet: place the goal order and the half-time'
              : 'The halves of this transfer are not entered: 0 for them',
          ]
        : []),
    ].join(' · ');
  }
  protected injuryLabel(choice: InjuryChoice) {
    return INJURY_CHOICES.find(c => c.value === choice)?.label ?? '';
  }
  protected injuryShort(choice: InjuryChoice) {
    return INJURY_CHOICES.find(c => c.value === choice)?.short ?? '';
  }
  protected readonly w = inject(WizardState);
  /** The toolbar of the step floats at the bottom (~78px with its gap): the position menu turns up above it, with a little air. */
  protected readonly overToolbar = 96;
  readonly readonly = input(false);
  protected readonly pointsTip = computed(
    () =>
      'Points: goals (head ×2), assists (before a head goal ×2), minus own goals' +
      (!this.w.points().positional
        ? ''
        : this.w.byHalves()
          ? ', and for each half played half the bonus of its position by the result: GK ±2, DEF ±1.5, MID ±1, FWD ±0.5, +0.25 in a draw; nothing for the half of an injury'
          : ', and the bonus of the position for the result: GK ±4, DEF ±3, MID ±2, FWD ±1, +0.5 in a draw; a transfer by his halves, 0 while they are not entered'),
  );
  protected signed(n: number) {
    return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
  }
}
