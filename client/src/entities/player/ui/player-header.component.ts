import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  AvatarComponent,
  MemorialRibbonComponent,
  PersonNameComponent,
} from '@shared/ui/kit';
import { initials } from '../lib/player-stats';

/**
 * A player at the top of a page or a card: large avatar, heading, a line of
 * facts (default slot), an optional eyebrow above the heading
 * (`header-eyebrow`) and an aside on the right (`header-aside`).
 */
@Component({
  selector: 'sfl-player-header',
  imports: [AvatarComponent, PersonNameComponent, MemorialRibbonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
    }
    .main {
      flex: 1 1 200px;
      min-width: 0;
    }
    .facts {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
    .aside {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }
  `,
  template: `
    <sfl-avatar
      [text]="ini()"
      [size]="size()"
      [accent]="accent()"
      [src]="src()"
    />
    <div class="main">
      <ng-content select="[header-eyebrow]" />
      @if (level() === 1) {
        <h1>
          <sfl-person-name
            [of]="person()"
            [text]="name()"
          />
          &ngsp;
          @if (deceased()) {
            <sfl-memorial-ribbon [size]="28" />
          }
        </h1>
      } @else {
        <h2>
          <sfl-person-name
            [of]="person()"
            [text]="name()"
          />
          &ngsp;
          @if (deceased()) {
            <sfl-memorial-ribbon [size]="20" />
          }
        </h2>
      }
      <div class="facts k-muted k-small">
        <ng-content />
      </div>
    </div>
    <div class="aside">
      <ng-content select="[header-aside]" />
    </div>
  `,
})
export class PlayerHeaderComponent {
  readonly name = input.required<string>();
  /** The id of the player, for the hint at the name. */
  readonly person = input<string | null>(null);
  readonly size = input<56 | 96>(56);
  readonly accent = input(false);
  /** The letters of the person (`lettersOf`); without them, those of the shown name. */
  readonly letters = input<string | null | undefined>(null);
  /** The picture of the player; without one, the initials. */
  readonly src = input<string | null>(null);
  readonly level = input<1 | 2>(2);
  /** The person has died: the ribbon next to the name (S8.32). */
  readonly deceased = input(false);

  protected readonly ini = computed(
    () => this.letters() || initials(this.name()),
  );
}
