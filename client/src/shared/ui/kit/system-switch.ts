import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  RATING_SYSTEMS,
  RatingSystemStore,
  seasonHasSystems,
  type RatingSystemName,
} from '@shared/store/rating-system.store';
import { SegmentedComponent } from './primitives';

/**
 * The switch of the rating system next to a table (S10.127): only for a season from S26/27
 * and for the career; an older season has the ancient system alone and shows nothing.
 */
@Component({
  selector: 'sfl-system-switch',
  imports: [SegmentedComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
  `,
  template: `
    @if (shown()) {
      <sfl-segmented
        label="Scoring system"
        [options]="systems"
        [value]="store.system()"
        (changed)="store.choose($any($event))"
      />
    }
  `,
})
export class SystemSwitchComponent {
  /** The season of the table: a year, or `all` for the career. */
  readonly season = input.required<string | number>();
  protected readonly store = inject(RatingSystemStore);
  protected readonly systems: readonly RatingSystemName[] = RATING_SYSTEMS;
  protected readonly shown = computed(() => seasonHasSystems(this.season()));
}
