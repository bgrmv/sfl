import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
// Straight from the files, not the index of the kit: the bar is in the first bundle (S12.3)
import { IconComponent } from '@shared/ui/kit/icon';
import { ButtonDirective } from '@shared/ui/kit/primitives';
import { GameNoteStore } from '../model/game-note.store';
import { dayText } from '@shared/lib/dates';

/** "Processing: game of 14 November 2015" and the button of its note, in the header (S10.40). */
@Component({
  selector: 'sfl-game-note-bar',
  imports: [ButtonDirective, IconComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: contents;
    }
    .bar {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .what {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 32px;
      padding: 0 4px 0 12px;
      border-radius: var(--sfl-radius-pill);
      background: var(--sfl-surface-2);
      font-size: var(--sfl-fs-sm);
    }
    .what a {
      color: inherit;
    }
    .stop {
      display: inline-grid;
      place-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--sfl-muted);
      cursor: pointer;
    }
    .stop:hover {
      color: var(--sfl-text);
    }
    .stop:focus-visible {
      outline: 2px solid var(--sfl-accent);
    }
  `,
  template: `
    @if (store.game(); as g) {
      <div
        class="bar"
        role="group"
        aria-label="The game being processed"
      >
        <span class="what">
          <a [routerLink]="['/admin/wizard', g.season, g.number]">
            Processing: game of {{ day() }}
          </a>
          <button
            type="button"
            class="stop"
            aria-label="Stop processing"
            title="Stop processing: the note stays with the game"
            (click)="store.stop()"
          >
            <sfl-icon
              name="close"
              [size]="14"
            />
          </button>
        </span>
        <button
          sflBtn
          size="sm"
          variant="ghost"
          type="button"
          data-note-button
          [attr.aria-expanded]="shown()"
          (click)="shown() ? store.close() : store.show()"
        >
          <sfl-icon
            name="notepad"
            [size]="16"
          />
          Note
        </button>
      </div>
    }
  `,
})
export class GameNoteBarComponent {
  protected readonly store = inject(GameNoteStore);
  protected readonly day = computed(() => dayText(this.store.game()!.day));
  protected readonly shown = computed(
    () => this.store.open() && !this.store.minimised(),
  );
}
