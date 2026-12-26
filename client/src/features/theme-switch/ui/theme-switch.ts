import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { SHELL_TEXTS } from '@shared/i18n/shell';
import { THEMES, ThemeStore } from '@shared/store/theme.store';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { SegmentedComponent } from '@shared/ui/kit/primitives';

/** Light, Dark or Auto (as the device has it); applied and kept at once (S10.50). */
@Component({
  selector: 'sfl-theme-switch',
  imports: [SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <sfl-segmented
      [label]="t().name"
      [options]="options()"
      [value]="value()"
      (changed)="choose($event)"
    />
  `,
})
export class ThemeSwitchComponent {
  private readonly theme = inject(ThemeStore);
  protected readonly t = computed(() => SHELL_TEXTS().theme);
  protected readonly options = computed(() => THEMES.map(x => this.t()[x]));
  protected readonly value = computed(() => this.t()[this.theme.choice()]);

  protected choose(label: string) {
    const theme = THEMES.find(t => this.t()[t] === label);
    if (theme) this.theme.choose(theme);
  }
}
