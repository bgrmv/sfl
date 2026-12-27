import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  computed,
} from '@angular/core';
import { FeatureService } from './feature';
import { KIT_TEXTS } from '@shared/i18n/kit';

const LOOP = 'M6.5 21.5 14.6 9c2.4-3.8.6-6.2-2.6-6.2S7 5.2 9.4 9l8.1 12.5';

/**
 * The black ribbon of a person who died: at the picture (`sfl-avatar`), without one at the name (S8.32, GLOSSARY: Состояние учётной
 * записи). Black with a light edge, so it is seen on the dark theme too. Named "In memory" for
 * screen readers. Shown only with `FF_PUBLIC_MEMORIAL_RIBBON`: every place of it follows the one flag.
 */
@Component({
  selector: 'sfl-memorial-ribbon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: inline-flex;
      margin-inline-start: 0.25em;
      vertical-align: middle;
    }
    :host:empty {
      display: none;
    }
    span {
      display: inline-flex;
    }
    path {
      fill: none;
      stroke-linejoin: round;
    }
    .edge {
      stroke: var(--sfl-text);
      stroke-width: 6;
    }
    .band {
      stroke: #000;
      stroke-width: 4.25;
    }
  `,
  template: `
    @if (on()) {
      <span
        role="img"
        [attr.aria-label]="t().inMemory"
        [attr.title]="t().inMemory"
        data-memorial
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          [attr.width]="size()"
          [attr.height]="size()"
        >
          <path
            class="edge"
            [attr.d]="loop"
          />
          <path
            class="band"
            [attr.d]="loop"
          />
        </svg>
      </span>
    }
  `,
})
export class MemorialRibbonComponent {
  readonly size = input(16);
  protected readonly t = KIT_TEXTS;
  protected readonly loop = LOOP;
  private readonly features = inject(FeatureService);
  protected readonly on = computed(() =>
    this.features.isOn('FF_PUBLIC_MEMORIAL_RIBBON'),
  );
}
