import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { KIT } from '@shared/ui/kit';
import type { GameCard } from '../model/game-card';

/** The MVPs of a game, each with their own medal, gold first (S10.165, S10.178). */
@Component({
  selector: 'sfl-game-mvps',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      font-size: var(--sfl-fs-sm);
    }
    .mvp {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .none {
      color: var(--sfl-muted);
    }
  `,
  template: `
    @for (m of mvps(); track m.id) {
      <span class="mvp">
        @if (m.place) {
          <sfl-mvp-medal [place]="m.place" />
        } @else {
          <sfl-badge tone="outline">MVP</sfl-badge>
        }
        {{ m.name }}
      </span>
    } @empty {
      <span class="none">No MVP</span>
    }
  `,
})
export class GameMvpsComponent {
  readonly mvps = input.required<GameCard['mvps']>();
}
