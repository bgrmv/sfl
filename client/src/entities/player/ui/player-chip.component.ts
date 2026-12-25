import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AvatarComponent,
  FeatureService,
  MemorialRibbonComponent,
} from '@shared/ui/kit';
import { initials } from '../lib/player-stats';

/**
 * A player in a row or a list: avatar, name (a link when `playerId` is set),
 * the shirt number and a projected second line.
 */
@Component({
  selector: 'sfl-player-chip',
  imports: [AvatarComponent, MemorialRibbonComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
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
      />
    }
    <span class="who">
      <span class="name">
        @if (link(); as id) {
          <a [routerLink]="['/players', id]">
            @if (bold()) {
              <b>{{ name() }}</b>
            } @else {
              {{ name() }}
            }
          </a>
        } @else if (bold()) {
          <b>{{ name() }}</b>
        } @else {
          {{ name() }}
        }
        @if (deceased()) {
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
  readonly number = input<number | null | undefined>(null);
  readonly size = input(32);
  readonly accent = input(false);
  readonly bold = input(false);
  /** Off when the picture stands in a cell of its own (S10.176). */
  readonly picture = input(true);
  /** The person has died: the ribbon next to the name (S8.32). */
  readonly deceased = input(false);
  /** The picture of the person or the Gravatar link; without one, the initials. */
  readonly src = input<string | null | undefined>(null);

  private readonly playerPage = inject(FeatureService).isOn('FF_PAGE_PLAYER');
  /** A link only while the page of a player is on: no link into a closed page. */
  protected readonly link = computed(() =>
    this.playerPage ? this.playerId() : null,
  );
  protected readonly ini = computed(() => initials(this.name()));
}
