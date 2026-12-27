import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  MAT_DIALOG_DATA,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { PlayersService } from '@entities/player';
import { ADMIN_NAMES, ButtonDirective } from '@shared/ui/kit';
import { AddPlayerComponent } from './add-player';

export interface QuickAddData {
  nickname: string;
}

/**
 * Quick add over the draft (S10.46): the wizard stays under it. Closes with the nickname (or the name) of
 * the player who can be picked now, added or brought back from the archive.
 */
@Component({
  selector: 'sfl-quick-add-player-dialog',
  imports: [
    MatDialogContent,
    MatDialogTitle,
    AddPlayerComponent,
    ButtonDirective,
  ],
  providers: [ADMIN_NAMES, PlayersService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Add a player to the league</h2>
    <mat-dialog-content>
      <sfl-add-player
        [quick]="true"
        [nickname]="data.nickname"
        (added)="ref.close($event.called)"
        (restored)="ref.close($event.called)"
      >
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="ref.close()"
        >
          Cancel
        </button>
      </sfl-add-player>
    </mat-dialog-content>
  `,
})
export class QuickAddPlayerDialogComponent {
  protected readonly data = inject<QuickAddData>(MAT_DIALOG_DATA);
  protected readonly ref =
    inject<MatDialogRef<QuickAddPlayerDialogComponent, string>>(MatDialogRef);
}
