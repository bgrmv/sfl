import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FeatureService } from '@shared/ui/kit';
import { ScoringFullComponent } from './scoring-full';
import { ScoringShortComponent } from './scoring-short';

/** How points work: the short page, or the one before it while FF_PUBLIC_SCORING_SHORT is off (S10.196). */
@Component({
  selector: 'sfl-scoring-page',
  imports: [ScoringFullComponent, ScoringShortComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (features.isOn('FF_PUBLIC_SCORING_SHORT')) {
      <sfl-scoring-short />
    } @else {
      <sfl-scoring-full />
    }
  `,
})
export class ScoringPageComponent {
  protected readonly features = inject(FeatureService);
}
