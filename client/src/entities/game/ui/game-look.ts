import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import type { GameLook } from '@sfl/schemas';
import { FeatureService } from '@shared/ui/kit';
import { GAME_TEXTS } from '../i18n';

interface Dress {
  /** A square picture cut in nine: the corners stay, the edges repeat, so it fits any size. */
  picture: string;
  /** The line around. */
  line: string;
  glow: string;
}

/**
 * What each look draws (S10.230). A new look is a line in `GAME_LOOKS`, one here and its label in
 * the texts; the cards and the pages take it as it is.
 */
const DRESSES: Record<Exclude<GameLook, 'plain'>, Dress> = {
  // Frost on a window, the choice of the owner (2026-12-30)
  'new-year': {
    picture: '/assets/looks/frost.svg',
    line: '#bfe0f0',
    glow: 'rgb(191 224 240 / 32%)',
  },
};

const shownLook = () => {
  const features = inject(FeatureService);
  return (look: GameLook | null | undefined) =>
    look && look !== 'plain' && features.isOn('FF_PUBLIC_GAMES_LOOK')
      ? look
      : null;
};

/**
 * The dress of a game over the box it stands in, which is `position: relative`: still, not read by
 * a screen reader and not pressed. The words of the look are in `sfl-game-look-label`.
 */
@Component({
  selector: 'sfl-game-look',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: contents;
    }
    span {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
    }
    .frame {
      border: 2px solid var(--line);
      box-shadow: inset 0 0 22px var(--glow);
    }
    .edges {
      --edge: var(--look-edge, 90px);
      border: solid transparent;
      border-width: var(--edge) var(--edge) 0;
      border-image: var(--picture) 100 100 0 / var(--edge) var(--edge) 0 round;
      border-radius: 0;
    }
  `,
  template: `
    @if (dress(); as d) {
      @if (part() !== 'frame') {
        <span
          class="edges"
          [style.--picture]="'url(' + d.picture + ')'"
        ></span>
      }
      @if (part() !== 'edges') {
        <span
          class="frame"
          [style.--line]="d.line"
          [style.--glow]="d.glow"
        ></span>
      }
    }
  `,
})
export class GameLookComponent {
  readonly look = input<GameLook | null>();
  /** The edges may lie under the score, and the frame over the whole card. */
  readonly part = input<'all' | 'edges' | 'frame'>('all');
  private readonly shown = shownLook();
  protected readonly dress = computed(() => {
    const look = this.shown(this.look());
    return look ? DRESSES[look] : null;
  });
}

/** The look in words, "New Year game", with a snowflake; nothing for a plain game. */
@Component({
  selector: 'sfl-game-look-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    span {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 8px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      color: #fff;
      font: 600 var(--sfl-fs-xs) / 1.3 var(--sfl-font-body);
    }
    svg {
      flex: none;
      width: 13px;
      height: 13px;
      fill: none;
      stroke: #dff1fb;
      stroke-width: 2;
      stroke-linecap: round;
    }
  `,
  template: `
    @if (text(); as words) {
      <span data-look>
        <svg
          viewBox="-12 -12 24 24"
          aria-hidden="true"
        >
          @for (turn of [0, 60, 120]; track turn) {
            <path
              [attr.transform]="'rotate(' + turn + ')'"
              d="M0-10V10M-3-8L0-5L3-8M-3 8L0 5L3 8"
            />
          }
        </svg>
        {{ words }}
      </span>
    }
  `,
})
export class GameLookLabelComponent {
  readonly look = input<GameLook | null>();
  private readonly shown = shownLook();
  protected readonly text = computed(() => {
    const look = this.shown(this.look());
    return look ? GAME_TEXTS().looks[look] : '';
  });
}
