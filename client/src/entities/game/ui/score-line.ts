import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TeamNameComponent } from '@shared/ui/kit';
import type { ScoreSides } from '../lib/team-label';

/** `Team Gromov 3 : 1 Team Romanenko` with the captains marked out (S10.182). */
@Component({
  selector: 'sfl-score-line',
  imports: [TeamNameComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sfl-team-name
      [name]="of().a"
      [person]="of().aId"
    />
    &ngsp;{{ of().score }}&ngsp;
    <sfl-team-name
      [name]="of().b"
      [person]="of().bId"
    />
  `,
})
export class ScoreLineComponent {
  readonly of = input.required<ScoreSides>();
}
