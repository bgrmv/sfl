import { Clipboard } from '@angular/cdk/clipboard';
import {
  NgClass,
  NgTemplateOutlet,
  LowerCasePipe,
  UpperCasePipe,
} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MESSAGE_TEXTS } from '@shared/i18n/messages';
import { injectNotifier } from '@shared/store/inject-notifier';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { IGameDTO } from '@entities/game';
import { IPlayerDTO } from '@entities/player';
import { PlayersService } from '@entities/player';
import { NilToDashPipe } from '@shared/pipes/nil-to-dash.pipe';
import { omit } from 'lodash-es';
import { filter, map, switchMap } from 'rxjs';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

@Component({
  selector: 'sfl-game-details',
  imports: [
    MatProgressBarModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    NilToDashPipe,
    MatTableModule,
    MatTooltipModule,
    DateTextPipe,
    LowerCasePipe,
    NgClass,
    NgTemplateOutlet,
    UpperCasePipe,
  ],
  templateUrl: './game-details.component.html',
  styleUrl: './game-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameDetailsComponent {
  protected readonly loading = signal<boolean>(false);
  private readonly clipboard = inject(Clipboard);
  private readonly notify = injectNotifier();
  private readonly playersService = inject(PlayersService);
  private readonly destroyRef = inject(DestroyRef);

  public readonly game = input.required<IGameDTO>();

  public readonly displayedColumns = [
    'nickname',
    'assists',
    'goalsByFoot',
    'goalsByHead',
    'goalsByPenalty',
    'isCaptain',
    'mvp',
    // 'isDual',
  ];

  public readonly dataSourceFirstDraft = computed(() => {
    const teamId = this.game().teams[0].id;

    return this.game()
      .statistics.filter(stat => stat.teamId === teamId)
      .map(stat => {
        const player = this.players()[stat.playerId];

        return {
          ...stat,
          ...omit(player, 'isCaptain'),
        };
      });
  });

  public readonly dataSourceSecondDraft = computed(() => {
    const teamId = this.game().teams[1].id;

    return this.game()
      .statistics.filter(stat => stat.teamId === teamId)
      .map(stat => {
        const player = this.players()[stat.playerId];

        return {
          ...stat,
          ...omit(player, 'isCaptain'),
        };
      });
  });

  /** The players of the game by id; loaded again when the game changes. */
  public readonly players = toSignal(
    toObservable(this.game).pipe(
      filter(Boolean),
      switchMap(game =>
        this.playersService.find(
          game.statistics.map(stat => stat.playerId).join(','),
        ),
      ),
      map(
        players =>
          Object.fromEntries(players.map(elem => [elem.id, elem])) as Record<
            string,
            IPlayerDTO
          >,
      ),
    ),
    { initialValue: {} as Record<string, IPlayerDTO> },
  );

  copy(target: string, message = MESSAGE_TEXTS().copied): void {
    this.clipboard.copy(target); // Copy the ID to the clipboard

    this.notify.success(message);
  }
}
