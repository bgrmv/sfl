import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconComponent } from '@shared/ui/kit';
import { GAME_STAGES, type GameStage } from '../model/game-stage';

/** What the stage asks of the signed-in person: confirm it now, or finish filling it. */
export type GameStageMine = 'turn' | 'finish' | null;

const MINE_LABEL = { turn: 'Your turn', finish: 'To finish' } as const;

/**
 * The stage of a game as an icon and its word (S10.145), the same in every view; the mark
 * of the signed-in person stands apart from it.
 */
@Component({
  selector: 'sfl-game-stage',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .stage {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 28px;
      padding: 0 10px;
      box-sizing: border-box;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius-pill);
      color: var(--sfl-text);
      font: 600 var(--sfl-fs-xs) var(--sfl-font-body);
      white-space: nowrap;
    }
    .detail {
      color: var(--sfl-muted);
      font-weight: 400;
    }
    [data-stage='next'] {
      background: var(--sfl-accent);
      border-color: var(--sfl-accent);
      color: var(--sfl-on-accent);
    }
    [data-stage='next'] .detail {
      color: inherit;
    }
    [data-stage='later'] {
      border-style: dashed;
      color: var(--sfl-muted);
    }
    [data-stage='missing'],
    [data-stage='skipped'] {
      color: var(--sfl-muted);
    }
    [data-stage='draft'] {
      border-style: dashed;
      border-color: var(--sfl-accent);
    }
    [data-stage='review'] {
      border-color: var(--sfl-note);
      color: var(--sfl-note);
    }
    [data-stage='published'] {
      border-color: var(--sfl-pos);
      background: color-mix(in srgb, var(--sfl-pos) 14%, transparent);
      color: var(--sfl-pos);
    }
    .mine {
      color: var(--sfl-muted);
      font-size: var(--sfl-fs-xs);
    }
    .mine[data-mine='turn'] {
      color: var(--sfl-accent);
      font-weight: 700;
    }
  `,
  template: `
    @let look = stageLook();
    <span
      class="stage"
      [attr.data-stage]="stage()"
      [attr.title]="look.hint"
    >
      <sfl-icon
        [name]="look.icon"
        [size]="size()"
      />
      {{ look.label }}
      @if (detail()) {
        <span class="detail">· {{ detail() }}</span>
      }
    </span>
    @if (mine(); as m) {
      <span
        class="mine"
        [attr.data-mine]="m"
      >
        {{ mineLabel[m] }}
      </span>
    }
  `,
})
export class GameStageComponent {
  readonly stage = input.required<GameStage>();
  /** A word after the stage: `1 of 2` confirmations. */
  readonly detail = input('');
  readonly mine = input<GameStageMine>(null);
  readonly size = input(16);
  protected readonly stageLook = computed(() => GAME_STAGES[this.stage()]);
  protected readonly mineLabel = MINE_LABEL;
}
