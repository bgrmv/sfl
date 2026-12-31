import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { GamesStore } from '@entities/game';
import { FIRST_SEASON, gameTags, seasonLabel, seasonOf } from '@sfl/domain';
import type { MediaDTO, MediaInput } from '@sfl/schemas';
import { dayText } from '@shared/lib/dates';
import { gameName } from '@shared/lib/game-name';
import { KIT } from '@shared/ui/kit';
import { MediaUploadComponent } from './media-upload.component';

/** Where new files go. */
export interface AddTo {
  season: number;
  gameId: string;
  /** Of a friendly game: it is not among the Saturdays of its season. */
  number: number;
}

/** New photos and videos with the season and the game they get at once (S15.10, S15.32). */
@Component({
  selector: 'sfl-media-add',
  imports: [MediaUploadComponent, ...KIT],
  providers: [GamesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .fields {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
      align-items: end;
    }
  `,
  template: `
    <div class="fields">
      <div class="k-field">
        <label for="media-season">Season</label>
        <select
          id="media-season"
          class="k-select"
          (change)="pickSeason($any($event.target).value)"
        >
          <option
            value=""
            [selected]="!season()"
          >
            By the date of the photo
          </option>
          @for (y of seasons; track y) {
            <option
              [value]="y"
              [selected]="y === season()"
            >
              {{ seasonName(y) }}
            </option>
          }
        </select>
      </div>
      <div class="k-field">
        <label for="media-game">Game</label>
        <select
          id="media-game"
          class="k-select"
          [disabled]="!season()"
          (change)="gameId.set($any($event.target).value)"
        >
          <option
            value=""
            [selected]="!gameId()"
          >
            No game
          </option>
          @for (g of games(); track g.id) {
            <option
              [value]="g.id"
              [selected]="g.id === gameId()"
            >
              {{ gameName(g.number) }} · {{ dayText(g.playedAt) }}
            </option>
          }
        </select>
      </div>
      <label class="k-check">
        <input
          type="checkbox"
          [checked]="hidden()"
          (change)="hidden.set($any($event.target).checked)"
        />
        Keep hidden until I mark them
      </label>
    </div>
    <sfl-media-upload
      [fields]="fields()"
      [tags]="tags()"
      (added)="added.emit($event)"
    />
  `,
})
export class MediaAddComponent {
  private readonly gamesStore = inject(GamesStore);
  /** The album the button was pressed in. */
  readonly to = input<AddTo | null>(null);
  readonly added = output<MediaDTO>();

  protected readonly gameName = gameName;
  protected readonly dayText = dayText;
  protected readonly seasonName = seasonLabel;
  protected readonly seasons = Array.from(
    { length: seasonOf(new Date()) - FIRST_SEASON + 1 },
    (_, i) => seasonOf(new Date()) - i,
  );
  protected readonly season = linkedSignal(() => this.to()?.season ?? null);
  protected readonly gameId = linkedSignal(() => this.to()?.gameId ?? '');
  protected readonly hidden = signal(false);
  protected readonly games = computed(() =>
    this.gamesStore
      .gamesEntities()
      .filter(g => g.season === this.season() && g.status !== 'furture'),
  );
  protected readonly fields = computed<MediaInput>(() => ({
    season: this.season() ?? undefined,
    gameId: this.gameId() || undefined,
    status: this.hidden() ? 'hidden' : undefined,
  }));
  protected readonly tags = computed(() =>
    gameTags(
      this.season(),
      this.games().find(g => g.id === this.gameId())?.number,
    ).map(t => t.label),
  );

  constructor() {
    effect(() => {
      const season = this.season();
      const to = this.to();
      if (!season) return;
      untracked(() =>
        this.gamesStore.initGamesStore({
          season,
          ...(to?.season === season ? { number: to.number } : {}),
        }),
      );
    });
  }

  protected pickSeason(value: string) {
    this.season.set(Number(value) || null);
    this.gameId.set('');
  }
}
