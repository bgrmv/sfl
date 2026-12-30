import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  type EnumPlayerPosition,
  type EnumPlayerPositionDetail,
} from '@sfl/schemas';
import { FlipDigitsComponent } from './flip';
import { PositionTileComponent } from './position-tile';
import { ShirtComponent } from './shirt';
import { TeamNameComponent } from './team-name';
import { KIT_TEXTS } from '@shared/i18n/kit';
import { type NamedPerson, PeopleTextComponent } from './people-text';
import { positionText } from '@shared/lib/position-text';

/** Every chart is `role="img"` with a text alternative (audit of the canvas, finding 5). */

@Component({
  selector: 'sfl-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      role="img"
      [attr.aria-label]="label() || t().charts.trend"
      [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
      [attr.width]="width()"
      [attr.height]="height()"
    >
      <path
        [attr.d]="path()"
        fill="none"
        stroke="var(--sfl-accent)"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  `,
})
export class SparklineComponent {
  readonly values = input.required<readonly number[]>();
  readonly width = input(80);
  readonly height = input(28);
  readonly label = input('');
  protected readonly t = KIT_TEXTS;
  readonly path = computed(() => {
    const v = this.values();
    const mx = Math.max(...v);
    const mn = Math.min(...v);
    const w = this.width();
    const h = this.height();
    return v
      .map(
        (x, i) =>
          `${i ? 'L' : 'M'}${((i * w) / Math.max(v.length - 1, 1)).toFixed(1)} ${(
            h -
            3 -
            ((x - mn) / (mx - mn || 1)) * (h - 6)
          ).toFixed(1)}`,
      )
      .join('');
  });
}

export interface Bar {
  readonly v: number;
  readonly win?: boolean;
  readonly label?: string;
}

/** Vertical bars: win is accent, not a win is outlined. */
@Component({
  selector: 'sfl-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    /* A whole season is wider than its card: it scrolls inside, not the page (S10.163) */
    .scroll {
      overflow-x: auto;
    }
    .wrap {
      display: flex;
      align-items: flex-end;
      gap: 4px;
      height: var(--h, 120px);
    }
    .col {
      flex: 1 0 20px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      height: 100%;
      font-size: 11px;
      gap: 2px;
    }
    .bar {
      width: 100%;
      min-height: 2px;
      background: var(--sfl-chip);
      border-radius: 2px 2px 0 0;
    }
    .bar.win {
      background: var(--sfl-accent);
    }
  `,
  template: `
    <div
      class="scroll"
      role="group"
      [attr.aria-label]="label() || t().charts.bars"
      [attr.tabindex]="bars().length > SCROLLS_FROM ? 0 : null"
    >
      <div
        class="wrap"
        role="img"
        [attr.aria-label]="label() || t().charts.bars"
        [style.--h.px]="height()"
      >
        @for (b of bars(); track $index) {
          <div class="col">
            <span class="k-num">{{ b.v }}</span>
            <div
              class="bar"
              [class.win]="b.win"
              [style.height.%]="(Math.max(0, b.v) / max()) * 80"
            ></div>
            @if (b.label) {
              <span class="k-muted">{{ b.label }}</span>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class BarsComponent {
  protected readonly Math = Math;
  /** So many bars may not fit a phone: the keyboard needs the focus to scroll them. */
  protected readonly SCROLLS_FROM = 10;
  readonly bars = input.required<readonly Bar[]>();
  readonly height = input(120);
  readonly label = input('');
  protected readonly t = KIT_TEXTS;
  readonly max = computed(() => Math.max(1, ...this.bars().map(b => b.v)));
}

export interface RadarAxis {
  readonly t: string;
  readonly a: number; // 0..1 player
  readonly b: number; // 0..1 league average, or the second player
}

@Component({
  selector: 'sfl-radar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="-140 -124 280 248"
      width="100%"
      style="max-width: 320px"
      role="img"
      [attr.aria-label]="t().charts.style(summary())"
    >
      @for (r of rings; track r) {
        <polygon
          [attr.points]="ring(r)"
          fill="none"
          stroke="var(--sfl-border)"
        />
      }
      <polygon
        [attr.points]="poly('b')"
        fill="none"
        [attr.stroke]="names() ? 'var(--sfl-team-red)' : 'var(--sfl-muted)'"
        [attr.stroke-width]="names() ? 2 : 1"
        [attr.stroke-dasharray]="names() ? '6 4' : '4 3'"
      />
      <polygon
        [attr.points]="poly('a')"
        fill="var(--sfl-accent)"
        fill-opacity=".25"
        stroke="var(--sfl-accent)"
        stroke-width="2"
      />
      @for (l of labels(); track l.t) {
        <text
          [attr.x]="l.x"
          [attr.y]="l.y"
          text-anchor="middle"
          font-size="10"
          fill="var(--sfl-muted)"
        >
          {{ l.t }}
        </text>
      }
    </svg>
  `,
})
export class RadarComponent {
  protected readonly t = KIT_TEXTS;
  readonly axes = input.required<readonly RadarAxis[]>();
  /** Two players on one radar: the first is the solid line, the second the dashed one (S10.223). */
  readonly names = input<readonly [string, string] | null>(null);
  protected readonly rings = [0.33, 0.66, 1];
  readonly summary = computed(() => {
    const values = (k: 'a' | 'b') =>
      this.axes()
        .map(a => `${a.t} ${Math.round(a[k] * 100)}%`)
        .join(', ');
    const names = this.names();
    return names
      ? `${names[0]}: ${values('a')}; ${names[1]}: ${values('b')}`
      : values('a');
  });
  private pt(i: number, r: number): [number, number] {
    const ang = (Math.PI * 2 * i) / this.axes().length - Math.PI / 2;
    return [Math.cos(ang) * r * 85, Math.sin(ang) * r * 85];
  }
  ring(r: number): string {
    return this.axes()
      .map((_, i) =>
        this.pt(i, r)
          .map(n => n.toFixed(1))
          .join(','),
      )
      .join(' ');
  }
  poly(k: 'a' | 'b'): string {
    return this.axes()
      .map((a, i) =>
        this.pt(i, a[k])
          .map(n => n.toFixed(1))
          .join(','),
      )
      .join(' ');
  }
  readonly labels = computed(() =>
    this.axes().map((a, i) => {
      const [x, y] = this.pt(i, 1.28);
      return { t: a.t, x, y: y + 3 };
    }),
  );
}

export interface PitchPlayer {
  readonly n: number;
  readonly name: string;
  readonly x: number; // 0..100
  readonly y: number; // 0..100 (0 = north, sea)
  readonly team: 'a' | 'b';
  readonly captain?: boolean;
  readonly position?: `${EnumPlayerPosition}` | null;
  readonly positionDetail?: `${EnumPlayerPositionDetail}` | null;
}

/**
 * Line-up map: the sea in the north, the dunes in the south. The label of a player has the tile
 * of the position (S10.28); the names and the positions are read from the label of the picture.
 */
@Component({
  selector: 'sfl-pitch',
  imports: [PositionTileComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .pitch {
      position: relative;
      aspect-ratio: 16 / 9;
      border-radius: var(--sfl-radius);
      overflow: hidden;
      background: linear-gradient(
        var(--sfl-sea) 0 18%,
        var(--sfl-surface-2) 18% 82%,
        var(--sfl-dune) 82%
      );
      border: 1px solid var(--sfl-border);
    }
    .zone {
      position: absolute;
      left: 8px;
      font-size: 11px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .p {
      position: absolute;
      transform: translate(-50%, -50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      font-size: 11px;
    }
    .label {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-top: 2px;
    }
    .dot {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-weight: 700;
    }
    .a .dot {
      background: var(--sfl-fill);
      box-shadow: inset 0 0 0 1px var(--sfl-team-yellow);
      color: var(--sfl-on-fill);
    }
    .b .dot {
      background: var(--sfl-team-red);
      color: var(--sfl-on-team-red);
    }
    /* A taller pitch on a phone: the labels with a tile do not cover the players */
    @media (max-width: 640px) {
      .pitch {
        aspect-ratio: 1;
      }
    }
  `,
  template: `
    <div
      class="pitch"
      role="img"
      [attr.aria-label]="summary()"
    >
      <span
        class="zone"
        style="top: 4px"
      >
        {{ t().charts.north }}
      </span>
      <span
        class="zone"
        style="bottom: 4px"
      >
        {{ t().charts.south }}
      </span>
      @for (p of players(); track p.n) {
        <div
          class="p"
          [class]="p.team"
          [style.left.%]="p.x"
          [style.top.%]="p.y"
        >
          <span class="dot">{{ p.captain ? 'C' : p.n }}</span>
          <span class="label">
            @if (p.position) {
              <sfl-position-tile
                [role]="p.position"
                [detail]="p.positionDetail"
                [team]="
                  p.team === 'a'
                    ? 'var(--sfl-team-yellow)'
                    : 'var(--sfl-team-red)'
                "
                [dense]="true"
              />
            }
            {{ p.name }}
          </span>
        </div>
      }
    </div>
  `,
})
export class PitchComponent {
  readonly players = input.required<readonly PitchPlayer[]>();
  protected readonly t = KIT_TEXTS;
  protected readonly summary = computed(() => {
    const names = this.players().map(p =>
      p.position
        ? `${p.name} (${positionText(p.position, p.positionDetail)})`
        : p.name,
    );
    return KIT_TEXTS().charts.lineup(names.length, names.join(', '));
  });
}

/** Score board of two teams; what is inside the element stands under the score. */
@Component({
  selector: 'sfl-scoreboard',
  imports: [
    PeopleTextComponent,
    FlipDigitsComponent,
    ShirtComponent,
    TeamNameComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    .sb {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 16px;
    }
    .board {
      position: relative;
      isolation: isolate;
      background: var(--sfl-score-bg);
      color: var(--sfl-text);
      padding: 20px;
      border-radius: var(--sfl-radius);
    }
    .side {
      display: flex;
      align-items: center;
      gap: 24px;
      min-width: 0;
    }
    .side.r {
      flex-direction: row-reverse;
    }
    .team {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      overflow-wrap: break-word;
    }
    .team.r {
      text-align: right;
      align-items: flex-end;
    }
    .name {
      font-family: var(--sfl-font-head);
      font-weight: 700;
      font-size: 28px;
      letter-spacing: 0.04em;
    }
    .score {
      font-family: var(--sfl-font-head);
      font-weight: 700;
      font-size: 56px;
      color: var(--sfl-accent);
      font-variant-numeric: tabular-nums;
      line-height: 1;
    }
    .sub {
      color: var(--sfl-muted);
      font-size: 13px;
    }
    @media (max-width: 640px) {
      .side,
      .side.r {
        flex-direction: column;
        gap: 6px;
      }
      .side:has(sfl-shirt) .team {
        text-align: center;
        align-items: center;
      }
    }
    @media (max-width: 520px) {
      .board {
        padding: 16px 12px;
      }
      .sb {
        gap: 8px;
      }
      .name {
        font-size: 18px;
        letter-spacing: 0;
      }
      .score {
        font-size: 40px;
      }
    }
  `,
  template: `
    <div
      class="board"
      data-theme="dark"
    >
      <!-- Under the words and the score: the look of the game (S10.230) -->
      <ng-content select="[backdrop]" />
      <div
        class="sb"
        role="group"
        [attr.aria-label]="aName() + ' ' + a() + ' to ' + b() + ' ' + bName()"
      >
        <div class="side">
          @if (aColor(); as color) {
            <sfl-shirt
              [color]="color"
              [number]="aNumber()"
              [captain]="true"
              [size]="72"
            />
          }
          <div class="team">
            <sfl-team-name
              class="name"
              [name]="aName()"
              [person]="aPerson()"
            />
            <span class="sub">
              <sfl-people-text
                [text]="aSub()"
                [people]="people()"
              />
            </span>
          </div>
        </div>
        <sfl-flip-digits
          class="score"
          [value]="a() + ':' + b()"
          [label]="a() + ' to ' + b()"
          [size]="56"
        />
        <div class="side r">
          @if (bColor(); as color) {
            <sfl-shirt
              [color]="color"
              [number]="bNumber()"
              [captain]="true"
              [size]="72"
            />
          }
          <div class="team r">
            <sfl-team-name
              class="name"
              [name]="bName()"
              [person]="bPerson()"
            />
            <span class="sub">
              <sfl-people-text
                [text]="bSub()"
                [people]="people()"
              />
            </span>
          </div>
        </div>
      </div>
      <ng-content />
    </div>
  `,
})
export class ScoreboardComponent {
  readonly aName = input.required<string>();
  readonly bName = input.required<string>();
  readonly a = input.required<number>();
  readonly b = input.required<number>();
  /** The captains, for the hints at their names. */
  readonly aPerson = input<string | null | undefined>(null);
  readonly bPerson = input<string | null | undefined>(null);
  readonly aSub = input('');
  readonly bSub = input('');
  /** The people that the lines under the teams may name. */
  readonly people = input<readonly NamedPerson[]>([]);
  /** The colour of a team puts its shirt on the board, with the number of the captain (S10.182). */
  readonly aColor = input('');
  readonly bColor = input('');
  readonly aNumber = input<number | null>(null);
  readonly bNumber = input<number | null>(null);
}

export interface CalendarCell {
  readonly d: number | null;
  readonly kind?: 'played' | 'next' | 'planned' | 'birthday' | 'skipped';
  readonly today?: boolean;
}

@Component({
  selector: 'sfl-month',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .g {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px;
      text-align: center;
      font-size: 13px;
    }
    .h {
      font-size: 11px;
      color: var(--sfl-muted);
      text-transform: uppercase;
    }
    .c {
      min-height: 32px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-radius: var(--sfl-radius);
      border: 1px solid transparent;
    }
    .c.played {
      background: var(--sfl-chip);
    }
    .c.next {
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
      font-weight: 700;
    }
    .c.planned {
      border: 1px dashed var(--sfl-muted);
    }
    .c.skipped {
      text-decoration: line-through;
      color: var(--sfl-muted);
    }
    .c.today {
      border: 2px solid var(--sfl-text);
    }
    .dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--sfl-accent);
    }
  `,
  template: `
    <div
      class="g"
      role="img"
      [attr.aria-label]="label() || t().month.label"
    >
      @for (d of t().month.days; track $index) {
        <span class="h">{{ d }}</span>
      }
      @for (c of cells(); track $index) {
        <span
          class="c k-num"
          [class]="c.kind ?? ''"
          [class.today]="c.today"
          [title]="title(c)"
        >
          {{ c.d }}
          @if (c.kind === 'birthday') {
            <span class="dot"></span>
          }
        </span>
      }
    </div>
  `,
})
export class MonthComponent {
  readonly cells = input.required<readonly CalendarCell[]>();
  readonly label = input('');
  protected readonly t = KIT_TEXTS;
  protected title(cell: CalendarCell): string {
    return cell.kind ? KIT_TEXTS().month.kinds[cell.kind] : '';
  }
}
