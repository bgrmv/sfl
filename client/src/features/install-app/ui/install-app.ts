import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { SHELL_TEXTS } from '@shared/i18n/shell';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { IconComponent } from '@shared/ui/kit/icon';
import { ButtonDirective } from '@shared/ui/kit/primitives';
import { InstallStore } from '../model/install.store';

/** The site as an application: a button where the browser has one, else how to do it (S10.240). */
@Component({
  selector: 'sfl-install-app',
  imports: [ButtonDirective, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .box {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      margin-top: 24px;
      padding: 16px 20px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-bg);
    }
    .text {
      flex: 1 1 280px;
    }
    h2 {
      margin: 0;
      font: 700 var(--sfl-fs-h3) var(--sfl-font-body);
      text-transform: none;
    }
    p {
      margin: 4px 0 0;
    }
  `,
  template: `
    @if (store.way(); as way) {
      <section
        class="box"
        aria-labelledby="install-app"
      >
        <div class="text">
          <h2 id="install-app">{{ t().title }}</h2>
          <p class="k-muted k-small">
            {{ way === 'button' ? t().text : t()[way] }}
          </p>
        </div>
        @if (way === 'button') {
          <button
            sflBtn
            type="button"
            (click)="store.install()"
          >
            <sfl-icon
              name="download"
              [size]="16"
            />
            {{ t().button }}
          </button>
        }
      </section>
    }
  `,
})
export class InstallAppComponent {
  protected readonly store = inject(InstallStore);
  protected readonly t = computed(() => SHELL_TEXTS().install);
}
