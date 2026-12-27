import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AvatarComponent,
  PageLinkPipe,
  MemorialRibbonComponent,
  PersonNameComponent,
} from '@shared/ui/kit';
import { initials } from '../lib/player-stats';

/**
 * A player in a row or a list: avatar, name (a link when `playerId` is set),
 * the shirt number and a projected second line.
 */
@Component({
  selector: 'sfl-player-chip',
  imports: [
    PageLinkPipe,
    PersonNameComponent,
    AvatarComponent,
    MemorialRibbonComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.wraps]': 'wraps()' },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }
    .who {
      min-width: 0;
      display: flex;
      flex-direction: column;
      line-height: 1.3;
    }
    .name {
      white-space: nowrap;
    }
    :host(.wraps) .name,
    :host(.wraps) .sub {
      white-space: normal;
      overflow-wrap: anywhere;
    }
    /* The number and the person: a line of their own under the name, as on the board */
    .sub {
      min-height: 1.3em;
      white-space: nowrap;
    }
  `,
  template: `
    @if (picture()) {
      <sfl-avatar
        [text]="ini()"
        [size]="size()"
        [accent]="accent()"
        [src]="src() ?? null"
        [deceased]="deceased()"
      />
    }
    <span class="who">
      <span class="name">
        @if (playerId(); as id) {
          <a [routerLink]="['/players', id] | sflPage">
            @if (bold()) {
              <b>
                <sfl-person-name
                  [of]="person() || playerId()"
                  [text]="name()"
                />
              </b>
            } @else {
              <sfl-person-name
                [of]="person() || playerId()"
                [text]="name()"
              />
            }
          </a>
        } @else if (bold()) {
          <b>
            <sfl-person-name
              [of]="person() || playerId()"
              [text]="name()"
            />
          </b>
        } @else {
          <sfl-person-name
            [of]="person() || playerId()"
            [text]="name()"
          />
        }
        @if (deceased() && !picture()) {
          <sfl-memorial-ribbon />
        }
      </span>
      <span class="sub k-muted k-small">
        @if (number()) {
          № {{ number() }}
        }
        <ng-content />
      </span>
    </span>
  `,
})
export class PlayerChipComponent {
  readonly name = input.required<string>();
  readonly playerId = input<string | null | undefined>(null);
  /** The id of a player whose name is not a link: the hint says who he is. */
  readonly person = input<string | null | undefined>(null);
  readonly number = input<number | null | undefined>(null);
  readonly size = input(32);
  readonly accent = input(false);
  readonly bold = input(false);
  /** Off when the picture stands in a cell of its own (S10.176). */
  readonly picture = input(true);
  /** A long name takes a second line instead of the width of the page (S10.189). */
  readonly wraps = input(false);
  /** The person has died: the ribbon at the picture, without one at the name (S8.32). */
  readonly deceased = input(false);
  /** The letters of the person (`lettersOf`); without them, those of the shown name. */
  readonly letters = input<string | null | undefined>(null);
  /** The picture of the person; without one, the initials. */
  readonly src = input<string | null | undefined>(null);

  protected readonly ini = computed(
    () => this.letters() || initials(this.name()),
  );
}
