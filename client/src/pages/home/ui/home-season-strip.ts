import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AvatarComponent,
  IconComponent,
  MemorialRibbonComponent,
  PageLinkPipe,
  PersonNameComponent,
} from '@shared/ui/kit';
import type { SeasonStrip } from '../model/home-view';
import { HOME_TEXTS } from '../i18n';

/**
 * Every Saturday of the season as a square (S10.199): the face of the captain who won, a handshake
 * for a draw; a square with a game leads to it (S10.233). The legend says it in words.
 */
@Component({
  selector: 'sfl-home-season-strip',
  imports: [
    AvatarComponent,
    IconComponent,
    MemorialRibbonComponent,
    NgTemplateOutlet,
    PageLinkPipe,
    PersonNameComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
    .cells {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(26px, 1fr));
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    @media (min-width: 900px) {
      .cells {
        grid-template-columns: repeat(26, minmax(0, 1fr));
      }
    }
    .cells li {
      display: block;
      aspect-ratio: 1;
    }
    .cells i,
    .cells a {
      display: block;
      width: 100%;
      height: 100%;
    }
    .cells a {
      border-radius: 2px;
      text-decoration: none;
    }
    .cells a:hover,
    .cells a:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 1px;
    }
    .cells a:hover {
      filter: brightness(1.15);
    }
    i {
      box-sizing: border-box;
      border-radius: 2px;
      background: var(--sfl-surface-2);
    }
    /* The square of the grid gives the size, not the picture */
    .cells sfl-avatar {
      display: flex;
      width: 100% !important;
      height: 100% !important;
      border-radius: 2px;
      /* Letters without a photo: not an empty Saturday */
      background: var(--sfl-chip);
      color: var(--sfl-text);
    }
    @media (max-width: 899px) {
      .cells sfl-avatar {
        font-size: 12px !important;
      }
    }
    sfl-icon {
      color: var(--sfl-draw);
    }
    .yellow {
      background: var(--sfl-team-yellow);
    }
    .red {
      background: var(--sfl-team-red);
    }
    .waiting {
      background: repeating-linear-gradient(
        -45deg,
        var(--sfl-muted) 0 2px,
        transparent 2px 6px
      );
      opacity: 0.6;
    }
    .skipped {
      background: linear-gradient(
        transparent 45%,
        var(--sfl-muted) 45% 55%,
        transparent 55%
      );
    }
    .next {
      border: 2px solid var(--sfl-text);
      background: transparent;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 18px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .legend sfl-icon {
      flex: none;
      width: 20px;
    }
    .legend i {
      width: 12px;
      height: 12px;
    }
  `,
  template: `
    <ol
      class="cells"
      [attr.aria-label]="t().season.label"
    >
      @for (c of strip().cells; track c.number) {
        <li [attr.aria-hidden]="c.link ? null : 'true'">
          @if (c.link) {
            <a
              [routerLink]="c.link | sflPage"
              [attr.aria-label]="c.title"
              [title]="c.title"
            >
              <ng-container
                [ngTemplateOutlet]="mark"
                [ngTemplateOutletContext]="{ $implicit: c, size: 48 }"
              />
            </a>
          } @else {
            <i
              [class]="c.mark"
              [title]="c.title"
            ></i>
          }
        </li>
      }
    </ol>
    <ul class="legend">
      @for (l of strip().legend; track l.face?.id ?? l.mark) {
        <li>
          <ng-container
            [ngTemplateOutlet]="mark"
            [ngTemplateOutletContext]="{ $implicit: l, size: 20 }"
          />
          <span>
            @if (l.face; as f) {
              <sfl-person-name
                [of]="f.id"
                [text]="f.name"
              />
              @if (f.deceased) {
                <sfl-memorial-ribbon />
              }
            }
            {{ l.text }}
          </span>
        </li>
      }
    </ul>

    <ng-template
      #mark
      let-m
      let-size="size"
    >
      @if (m.face) {
        <sfl-avatar
          [text]="m.face.letters"
          [src]="m.face.src"
          [size]="size"
        />
      } @else if (m.mark === 'draw') {
        <sfl-icon
          name="draw"
          class="fill"
          [size]="size"
        />
      } @else {
        <i
          [class]="m.mark"
          aria-hidden="true"
        ></i>
      }
    </ng-template>
  `,
})
export class HomeSeasonStripComponent {
  readonly strip = input.required<SeasonStrip>();
  protected readonly t = HOME_TEXTS;
}
