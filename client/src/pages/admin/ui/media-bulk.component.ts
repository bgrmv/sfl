import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { GamesStore } from '@entities/game';
import { MediaService } from '@entities/media';
import { FIRST_SEASON, parseTagList, seasonLabel, seasonOf } from '@sfl/domain';
import type { ApiResult, MediaDTO, TagDTO } from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { dayText } from '@shared/lib/dates';
import { gameName } from '@shared/lib/game-name';
import { injectNotifier } from '@shared/store/inject-notifier';
import { ConfirmDialogComponent } from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { KIT, type SelectOption } from '@shared/ui/kit';
import { concatMap, from, last, of, switchMap } from 'rxjs';
import {
  type BulkChoice,
  bulkInput,
  EMPTY_BULK,
  hasChoice,
} from '../model/media-bulk';
import { TagInputComponent } from './tag-input.component';

/**
 * What to do with the chosen files (S15.10): it stands at the bottom of the screen while the list
 * is scrolled, the marks unfold over it (S15.32).
 */
@Component({
  selector: 'sfl-media-bulk',
  imports: [TagInputComponent, ...KIT],
  providers: [GamesStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      position: sticky;
      z-index: 5;
      bottom: calc(var(--sfl-shell-bottom, 0px) + 8px);
      display: block;
    }
    section {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      max-height: 70dvh;
      padding: 12px var(--sfl-pad-card);
      overflow-y: auto;
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      box-shadow: 0 -8px 24px rgb(0 0 0 / 35%);
    }
    /* An open list of players or tags hangs under its field: it needs the place */
    section:has([role='listbox']) {
      min-height: min(420px, 70dvh);
    }
    .fields {
      display: grid;
      gap: var(--sfl-gap);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
      flex: 1;
      align-content: start;
    }
  `,
  template: `
    <section aria-label="The chosen files">
      @if (marking()) {
        <div class="fields">
          <div class="k-field">
            <label for="bulk-season">Season</label>
            <select
              id="bulk-season"
              class="k-select"
              (change)="
                choose({ season: $any($event.target).value, game: 'keep' })
              "
            >
              <option
                value="keep"
                [selected]="bulk().season === 'keep'"
              >
                Do not change
              </option>
              <option value="unknown">Year unknown</option>
              @for (y of seasons; track y) {
                <option
                  [value]="y"
                  [selected]="bulk().season === '' + y"
                >
                  {{ seasonName(y) }}
                </option>
              }
            </select>
          </div>
          <div class="k-field">
            <label for="bulk-game">Game</label>
            <select
              id="bulk-game"
              class="k-select"
              (change)="choose({ game: $any($event.target).value })"
            >
              <option
                value="keep"
                [selected]="bulk().game === 'keep'"
              >
                {{ games().length ? 'Do not change' : 'Choose a season first' }}
              </option>
              <option
                value="none"
                [selected]="bulk().game === 'none'"
              >
                No game
              </option>
              @for (g of games(); track g.id) {
                <option
                  [value]="g.id"
                  [selected]="bulk().game === g.id"
                >
                  {{ gameName(g.number) }} · {{ dayText(g.playedAt) }}
                </option>
              }
            </select>
          </div>
          <div class="k-field">
            <span
              class="k-label"
              aria-hidden="true"
            >
              Add players
            </span>
            <sfl-select
              label="Add players"
              placeholder="Find a player"
              [options]="players()"
              [multiple]="true"
              [values]="bulk().players"
              (valuesChange)="choose({ players: $event })"
            />
          </div>
          <sfl-tag-input
            label="Add tags"
            [known]="tags()"
            [labels]="labels()"
            (labelsChange)="choose({ tags: $event.join(', ') })"
          />
        </div>
        @if (squad().length) {
          <div class="k-row">
            <button
              sflBtn
              size="sm"
              variant="ghost"
              type="button"
              (click)="choose({ players: squad() })"
            >
              Everybody of the game ({{ squad().length }})
            </button>
          </div>
        }
      }
      <div class="k-row">
        <b role="status">{{ ids().length }} chosen</b>
        <button
          sflBtn
          size="sm"
          type="button"
          [variant]="marking() ? 'ghost' : 'primary'"
          [attr.aria-expanded]="marking()"
          [disabled]="busy()"
          (click)="marking.set(!marking())"
        >
          {{ marking() ? 'Fold the marks' : 'Mark…' }}
        </button>
        <button
          sflBtn
          size="sm"
          type="button"
          [variant]="ready() ? 'primary' : 'ghost'"
          [disabled]="busy()"
          (click)="apply('published')"
        >
          {{ ready() ? 'Apply and publish' : 'Publish' }}
        </button>
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          [disabled]="busy()"
          (click)="apply('hidden')"
        >
          {{ ready() ? 'Apply, keep hidden' : 'Hide' }}
        </button>
        <button
          sflBtn
          size="sm"
          variant="danger"
          type="button"
          [disabled]="busy()"
          (click)="askDelete()"
        >
          Delete
        </button>
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          [disabled]="busy()"
          (click)="cleared.emit()"
        >
          Cancel
        </button>
      </div>
    </section>
  `,
})
export class MediaBulkComponent {
  private readonly media = inject(MediaService);
  private readonly gamesStore = inject(GamesStore);
  private readonly dialog = inject(MatDialog);
  private readonly notify = injectNotifier();

  readonly ids = input.required<readonly string[]>();
  readonly tags = input<readonly TagDTO[]>([]);
  readonly players = input<readonly SelectOption[]>([]);
  readonly cleared = output();
  /** Something was changed, or a part of it before a failure: the list is to be read again. */
  readonly done = output<{ ok: boolean }>();

  protected readonly gameName = gameName;
  protected readonly dayText = dayText;
  protected readonly seasonName = seasonLabel;
  protected readonly seasons = Array.from(
    { length: seasonOf(new Date()) - FIRST_SEASON + 1 },
    (_, i) => seasonOf(new Date()) - i,
  );
  protected readonly marking = signal(false);
  protected readonly bulk = signal<BulkChoice>(EMPTY_BULK);
  protected readonly busy = signal(false);
  protected readonly ready = computed(() => hasChoice(this.bulk()));
  protected readonly labels = computed(
    () => parseTagList(this.bulk().tags).labels,
  );
  private readonly season = computed(() => Number(this.bulk().season) || null);
  protected readonly games = computed(() =>
    this.gamesStore
      .gamesEntities()
      .filter(g => g.season === this.season() && g.status !== 'furture'),
  );
  /** Who played the chosen game. */
  protected readonly squad = computed<string[]>(() => {
    const game = this.games().find(g => g.id === this.bulk().game);
    return (game?.statistics ?? []).map(s => s.playerId);
  });

  constructor() {
    effect(() => {
      const season = this.season();
      if (season) untracked(() => this.gamesStore.initGamesStore({ season }));
    });
  }

  protected choose(change: Partial<BulkChoice>) {
    this.bulk.update(old => ({ ...old, ...change }));
  }

  protected apply(status: MediaDTO['status']) {
    const input = bulkInput(this.ids(), this.bulk(), status);
    this.busy.set(true);
    this.media
      .bulk(input)
      .pipe(toResult())
      .subscribe(result =>
        this.after(result, `${input.ids.length} files saved`),
      );
  }

  protected askDelete() {
    const ids = [...this.ids()];
    this.dialog
      .open(ConfirmDialogComponent, {
        data: {
          title: `Delete ${ids.length} files?`,
          text: 'The files and their copies are erased from the site. This cannot be undone. To take them off the public pages only, use Hide.',
          confirmLabel: 'Delete',
        },
      })
      .afterClosed()
      .pipe(
        switchMap((yes: boolean) => {
          if (!yes) return of(null);
          this.busy.set(true);
          return from(ids).pipe(
            concatMap(id => this.media.delete(id)),
            last(),
            toResult(),
          );
        }),
      )
      .subscribe(result => {
        if (result) this.after(result, `${ids.length} files deleted`);
      });
  }

  private after(result: ApiResult<unknown>, message: string) {
    this.busy.set(false);
    if (result.ok) this.notify.success(message);
    else this.notify.fail(apiErrorMessage(result.error));
    this.done.emit({ ok: result.ok });
  }
}
