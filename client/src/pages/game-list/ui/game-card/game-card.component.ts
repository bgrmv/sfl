import { weeksInSeason } from '@sfl/domain';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';

import { LowerCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router } from '@angular/router';
import { IGameDTO } from '@entities/game';
import { AuthService } from '@shared/auth/auth.service';
import { differenceInCalendarDays, isBefore } from 'date-fns';
import { EnumGameStatus } from '@entities/game';
import { DateTextPipe } from '@shared/pipes/date-text.pipe';

@Component({
  selector: 'sfl-game-card',
  imports: [
    MatIconModule,
    MatCardModule,
    MatButtonModule,
    MatTooltipModule,
    DateTextPipe,
    LowerCasePipe,
  ],
  templateUrl: './game-card.component.html',
  styleUrl: './game-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameCardComponent {
  private readonly router = inject(Router);
  private activatedRouter = inject(ActivatedRoute);
  protected readonly authService = inject(AuthService);

  public gameCard = input.required<IGameDTO>();
  public readonly enumGameStatus = EnumGameStatus;

  protected readonly totalWeeks = computed(() => {
    const { season } = this.gameCard();
    return weeksInSeason(Number(season));
  });

  public readonly hasGamePlayed = computed(() => {
    return this.gameCard
      ? isBefore(this.gameCard().playedAt, new Date())
      : false;
  });

  protected readonly daysLeft = computed(() => {
    const gameDate = new Date(this.gameCard().playedAt);

    // Calculate the difference in days
    return differenceInCalendarDays(gameDate, new Date());
  });

  protected readonly wonTeamClass = computed(() => {
    if (this.gameCard().metadata?.isTeamFromFirstDraftWon === true) {
      return this.gameCard().teams.at(0)?.name;
    }
    if (this.gameCard().metadata?.isTeamFromSecondDraftWon === true) {
      return this.gameCard().teams.at(1)?.name;
    }

    return '';
  });

  protected readonly teamNamesByDraft = computed(() => {
    return {
      firstDraft: this.gameCard().teams[0].name,
      secondDraft: this.gameCard().teams[1].name,
    };
  });

  openDetails() {
    const { season, number } = this.gameCard();
    this.router.navigate(['games', 'details', season, number]);
  }

  createGame() {
    const { number, season, status, playedAt } = this.gameCard();

    this.router.navigate(['games', 'create'], {
      queryParams: { number, season, status, playedAt: playedAt.toISOString() },
    });
  }

  edit() {
    const { season, number } = this.gameCard();
    this.router.navigate(['admin', 'wizard', season, number]);
  }
}
