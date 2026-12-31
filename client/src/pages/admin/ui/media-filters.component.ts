import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FIRST_SEASON, seasonLabel, seasonOf } from '@sfl/domain';
import type { TagDTO } from '@sfl/schemas';
import { KIT, type SelectOption } from '@shared/ui/kit';
import {
  chipsOf,
  EVERYTHING,
  isDay,
  type MediaView,
  readGame,
  wholeYear,
  yearOf,
} from '../model/media-view';

const SHOW = ['Everything', 'Without tags', 'Hidden'] as const;
const SHOWN = [null, 'untagged', 'hidden'] as const;
const ORDERS: readonly { id: MediaView['sort']; label: string }[] = [
  { id: 'new', label: 'Newest first' },
  { id: 'old', label: 'Oldest first' },
  { id: 'added', label: 'Added last' },
];

/** The filters and the order of the archive (S15.32): what is chosen stands under them, one by one. */
@Component({
  selector: 'sfl-media-filters',
  imports: [...KIT],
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
      grid-template-columns: repeat(auto-fit, minmax(min(45%, 170px), 1fr));
      align-items: start;
    }
    .more {
      padding-top: var(--sfl-gap);
      border-top: 1px solid var(--sfl-border);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 32px;
      padding: 0 12px;
      border: 1px solid var(--sfl-accent);
      border-radius: var(--sfl-radius-pill);
      background: transparent;
      color: var(--sfl-text);
      font: 500 var(--sfl-fs-xs) var(--sfl-font-body);
      cursor: pointer;
    }
    .chip:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
  `,
  template: `
    <div class="k-row">
      <sfl-segmented
        label="Show"
        [options]="SHOW"
        [value]="shown()"
        (changed)="pickShown($event)"
      />
      <button
        sflBtn
        variant="ghost"
        size="sm"
        type="button"
        [attr.aria-expanded]="more()"
        (click)="more.set(!more())"
      >
        <sfl-icon
          aria-hidden="true"
          name="filter"
          [size]="16"
        />
        {{ more() ? 'Fewer filters' : 'More filters' }}
      </button>
    </div>
    <div class="fields">
      <div class="k-field">
        <label for="view-season">Season</label>
        <select
          id="view-season"
          class="k-select"
          (change)="pickSeason($any($event.target).value)"
        >
          <option
            value=""
            [selected]="view().season === null"
          >
            All seasons
          </option>
          @for (y of seasons; track y) {
            <option
              [value]="y"
              [selected]="view().season === y"
            >
              {{ seasonName(y) }}
            </option>
          }
          <option
            value="unknown"
            [selected]="view().season === 'unknown'"
          >
            Year unknown
          </option>
        </select>
      </div>
      <div class="k-field">
        <label for="view-game">Game</label>
        <input
          id="view-game"
          class="k-input"
          type="text"
          autocomplete="off"
          enterkeyhint="search"
          placeholder="43 or 26-27 43"
          [attr.aria-invalid]="wrongGame()"
          [attr.aria-describedby]="wrongGame() ? 'view-game-hint' : null"
          [value]="gameText()"
          (change)="pickGame($any($event.target).value)"
        />
        @if (wrongGame()) {
          <span
            id="view-game-hint"
            class="k-hint"
            role="alert"
          >
            Write a number, or a season and a number: 26-27 43.
          </span>
        }
      </div>
      <div class="k-field">
        <label for="view-year">Year</label>
        <select
          id="view-year"
          class="k-select"
          (change)="pickYear($any($event.target).value)"
        >
          <option
            value=""
            [selected]="!year()"
          >
            {{ view().from || view().to ? 'By the days below' : 'All years' }}
          </option>
          @for (y of years; track y) {
            <option
              [value]="y"
              [selected]="y === year()"
            >
              {{ y }}
            </option>
          }
        </select>
      </div>
      <div class="k-field">
        <label for="view-sort">Order</label>
        <select
          id="view-sort"
          class="k-select"
          (change)="changed.emit({ sort: $any($event.target).value })"
        >
          @for (o of ORDERS; track o.id) {
            <option
              [value]="o.id"
              [selected]="o.id === view().sort"
            >
              {{ o.label }}
            </option>
          }
        </select>
      </div>
    </div>
    @if (more()) {
      <div
        class="fields more"
        role="group"
        aria-label="More filters"
      >
        <div class="k-field">
          <label for="view-from">From</label>
          <sfl-date-input
            inputId="view-from"
            label="From"
            [value]="from()"
            [invalid]="wrongDay() === 'from'"
            (committed)="pickDay('from', $event)"
          />
        </div>
        <div class="k-field">
          <label for="view-to">To</label>
          <sfl-date-input
            inputId="view-to"
            label="To"
            [value]="to()"
            [invalid]="wrongDay() === 'to'"
            (committed)="pickDay('to', $event)"
          />
        </div>
        <div class="k-field">
          <label for="view-of">Belongs to</label>
          <select
            id="view-of"
            class="k-select"
            (change)="changed.emit({ of: $any($event.target).value || null })"
          >
            <option
              value=""
              [selected]="!view().of"
            >
              Games and the rest
            </option>
            <option
              value="games"
              [selected]="view().of === 'games'"
            >
              Games only
            </option>
            <option
              value="none"
              [selected]="view().of === 'none'"
            >
              Without a game
            </option>
          </select>
        </div>
        <div class="k-field">
          <label for="view-kind">Kind</label>
          <select
            id="view-kind"
            class="k-select"
            (change)="changed.emit({ kind: $any($event.target).value || null })"
          >
            <option
              value=""
              [selected]="!view().kind"
            >
              Photos and videos
            </option>
            <option
              value="photo"
              [selected]="view().kind === 'photo'"
            >
              Photos
            </option>
            <option
              value="video"
              [selected]="view().kind === 'video'"
            >
              Videos
            </option>
          </select>
        </div>
        <div class="k-field">
          <span
            class="k-label"
            aria-hidden="true"
          >
            Tags
          </span>
          <sfl-select
            label="Tags"
            placeholder="Find a tag"
            [options]="tagOptions()"
            [multiple]="true"
            [values]="view().tags"
            (valuesChange)="changed.emit({ tags: $event })"
          />
        </div>
        <div class="k-field">
          <span
            class="k-label"
            aria-hidden="true"
          >
            Players
          </span>
          <sfl-select
            label="Players"
            placeholder="Find a player"
            [options]="players()"
            [multiple]="true"
            [values]="view().players"
            (valuesChange)="changed.emit({ players: $event })"
          />
        </div>
        @if (view().players.length + view().tags.length > 1) {
          <div class="k-field">
            <span class="k-label">Photos with</span>
            <sfl-segmented
              label="Photos with"
              [options]="MATCH"
              [value]="MATCH[view().match === 'any' ? 1 : 0]"
              (changed)="
                changed.emit({ match: $event === MATCH[1] ? 'any' : 'all' })
              "
            />
          </div>
        }
      </div>
    }
    @if (chips().length) {
      <div
        class="k-row"
        role="group"
        aria-label="Chosen filters"
      >
        @for (c of chips(); track c.id) {
          <button
            class="chip"
            type="button"
            [attr.aria-label]="'Remove ' + c.label"
            (click)="changed.emit(c.off)"
          >
            <sfl-person-name
              [of]="c.person"
              [text]="c.label"
            />
            <span aria-hidden="true">×</span>
          </button>
        }
        <button
          sflBtn
          variant="ghost"
          size="sm"
          type="button"
          (click)="clear()"
        >
          Clear all
        </button>
      </div>
    }
  `,
})
export class MediaFiltersComponent {
  readonly view = input.required<MediaView>();
  readonly tags = input<readonly TagDTO[]>([]);
  readonly players = input<readonly SelectOption[]>([]);
  readonly changed = output<Partial<MediaView>>();

  protected readonly SHOW = SHOW;
  protected readonly ORDERS = ORDERS;
  protected readonly MATCH = ['All of them', 'Any of them'] as const;
  protected readonly seasons = Array.from(
    { length: seasonOf(new Date()) - FIRST_SEASON + 1 },
    (_, i) => seasonOf(new Date()) - i,
  );
  /** The first season began the year before its own. */
  protected readonly years = Array.from(
    { length: new Date().getFullYear() - FIRST_SEASON + 2 },
    (_, i) => new Date().getFullYear() - i,
  );

  /** A link with a filter that is folded away opens it: nothing works unseen. */
  protected readonly more = signal(false);
  protected readonly shown = computed(
    () => SHOW[SHOWN.indexOf(this.view().show)],
  );
  protected readonly year = computed(() => yearOf(this.view()));
  protected readonly from = computed(() => this.view().from ?? '');
  protected readonly to = computed(() => this.view().to ?? '');
  protected readonly wrongDay = linkedSignal<'from' | 'to' | null>(() => {
    this.view();
    return null;
  });
  protected readonly gameText = computed(() => String(this.view().game ?? ''));
  protected readonly wrongGame = linkedSignal(() => {
    this.view();
    return false;
  });

  protected readonly tagOptions = computed<SelectOption[]>(() =>
    this.tags()
      .filter(t => t.counts.media > 0 || this.view().tags.includes(t.id))
      .map(t => ({
        id: t.id,
        label: `#${t.label}`,
        also: t.aliases.join(' '),
        meta: String(t.counts.media),
      })),
  );
  protected readonly chips = computed(() => {
    const players = new Map(this.players().map(p => [p.id, p.label]));
    const tags = new Map(this.tags().map(t => [t.id, t.label]));
    return chipsOf(this.view(), {
      player: id => players.get(id) ?? 'Player',
      tag: id => tags.get(id) ?? '…',
    });
  });

  protected seasonName(year: number) {
    return seasonLabel(year);
  }

  protected pickShown(name: string) {
    this.changed.emit({ show: SHOWN[SHOW.findIndex(s => s === name)] ?? null });
  }

  protected pickSeason(value: string) {
    this.changed.emit({
      season: value === 'unknown' ? value : Number(value) || null,
    });
  }

  protected pickGame(text: string) {
    const game = readGame(text);
    this.wrongGame.set(!game);
    if (game) this.changed.emit(game);
  }

  protected pickYear(value: string) {
    this.changed.emit(wholeYear(Number(value) || null));
  }

  protected pickDay(end: 'from' | 'to', value: string) {
    const wrong = !!value && !isDay(value);
    this.wrongDay.set(wrong ? end : null);
    if (!wrong) this.changed.emit({ [end]: value || null });
  }

  /** The order stays: it hides nothing. */
  protected clear() {
    this.changed.emit({ ...EVERYTHING, sort: this.view().sort });
  }
}
