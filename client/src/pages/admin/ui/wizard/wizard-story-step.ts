import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { STORY_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/**
 * The story of the game (S10.128): an optional step before the review, the text people read first
 * on the game page, and who wrote it: an account of the site, found by search (S10.132). Written
 * once the game is known, so it has its own room.
 */
@Component({
  selector: 'sfl-wizard-story-step',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
    }
    .lead {
      margin: 0;
      color: var(--sfl-muted);
    }
    .story textarea {
      box-sizing: border-box;
      width: 100%;
      min-height: 22em;
      resize: vertical;
      font-size: var(--sfl-fs-body);
      line-height: 1.6;
    }
    .foot {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--sfl-gap);
    }
    .author {
      max-width: 360px;
    }
    .k-hint {
      margin: 0;
    }
  `,
  template: `
    <p class="lead">
      Optional. The story of the match: how it went, the moments, the mood.
      Public with the game, the first thing people read; goals and assists
      already go to the statistics.
    </p>
    <div class="k-field story">
      <label for="wz-description">Story of the game</label>
      <textarea
        id="wz-description"
        class="k-input"
        rows="14"
        placeholder="How it went, the moments, the mood"
        [attr.maxlength]="storyMax"
        [value]="w.game().description"
        [disabled]="w.locked()"
        (input)="typed.set($any($event.target).value.length)"
        (change)="
          typed.set(null); w.setText('description', $any($event.target).value)
        "
      ></textarea>
      <span class="k-hint foot">
        <span>Plain text; an empty line starts a new paragraph.</span>
        <span data-story-length>{{ length() }} / {{ storyMax }}</span>
      </span>
    </div>
    <div class="k-field author">
      <span
        class="k-label"
        aria-hidden="true"
      >
        Author (optional)
      </span>
      <sfl-select
        label="Author of the story"
        placeholder="Find a person of the site"
        [options]="w.storyAuthorOptions()"
        [value]="w.game().storyAuthorId ?? null"
        [disabled]="w.locked()"
        (valueChange)="w.setStoryAuthor($event)"
      />
      <span class="k-hint">
        A registered person of the site. Shown under the story on the game page
        as the first name, the first letter of the surname and the nickname.
      </span>
    </div>
  `,
})
export class WizardStoryStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly storyMax = STORY_MAX;
  /** The length while typing, before the text reaches the store on change. */
  protected readonly typed = signal<number | null>(null);
  protected readonly length = computed(
    () => this.typed() ?? (this.w.game().description ?? '').length,
  );

  constructor() {
    this.w.loadStoryAuthors();
  }
}
