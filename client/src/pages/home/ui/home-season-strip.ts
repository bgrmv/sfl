import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SeasonStrip } from '../model/home-view';
import { HOME_TEXTS } from '../i18n';

/** Every Saturday of the season in one line, two on a phone (S10.199). The legend says it in words. */
@Component({
  selector: 'sfl-home-season-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: grid;
      gap: 12px;
    }
    .cells {
      display: grid;
      grid-template-columns: repeat(26, minmax(0, 1fr));
      gap: 3px;
    }
    @media (min-width: 900px) {
      .cells {
        grid-template-columns: none;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
      }
    }
    .cells i {
      height: 28px;
    }
    i {
      box-sizing: border-box;
      border-radius: 2px;
      background: var(--sfl-surface-2);
    }
    .yellow {
      background: var(--sfl-team-yellow);
    }
    .red {
      background: var(--sfl-team-red);
    }
    .draw {
      background: var(--sfl-muted);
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
    ul {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 18px;
      margin: 0;
      padding: 0;
      list-style: none;
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    li {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    li i {
      width: 12px;
      height: 12px;
    }
  `,
  template: `
    <div
      class="cells"
      aria-hidden="true"
    >
      @for (c of strip().cells; track c.number) {
        <i
          [class]="c.mark"
          [title]="c.title"
        ></i>
      }
    </div>
    <ul [attr.aria-label]="t().season.label">
      @for (l of strip().legend; track l.mark) {
        <li>
          <i
            [class]="l.mark"
            aria-hidden="true"
          ></i>
          {{ l.text }}
        </li>
      }
    </ul>
  `,
})
export class HomeSeasonStripComponent {
  readonly strip = input.required<SeasonStrip>();
  protected readonly t = HOME_TEXTS;
}
