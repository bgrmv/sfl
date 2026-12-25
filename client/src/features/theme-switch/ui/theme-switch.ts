import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { THEMES, ThemeStore } from '@shared/store/theme.store';
// Straight from the files, not the index of the kit: see app.component.ts (S12.3)
import { SegmentedComponent } from '@shared/ui/kit/primitives';

const LABELS = { light: 'Light', dark: 'Dark', auto: 'Auto' } as const;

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
      label="Theme"
      [options]="options"
      [value]="value()"
      (changed)="choose($event)"
    />
  `,
})
export class ThemeSwitchComponent {
  private readonly theme = inject(ThemeStore);
  protected readonly options = Object.values(LABELS);
  protected readonly value = computed(() => LABELS[this.theme.choice()]);

  protected choose(label: string) {
    const theme = THEMES.find(t => LABELS[t] === label);
    if (theme) this.theme.choose(theme);
  }
}
