import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FAN_NAME_MAX, STORY_MAX } from '@sfl/schemas';
import { FeatureService, KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardTagsComponent } from './wizard-tags';

/**
 * The story of the game (S10.128): an optional step before the review, the text people read first
 * on the game page, and who wrote it: an account of the site, found by search (S10.132). Written
 * once the game is known, so it has its own room. The fans of the game too (S10.141): people of
 * the site who do not play it (Recent first), or a new fan written down here once.
 */
@Component({
  selector: 'sfl-wizard-story-step',
  imports: [WizardTagsComponent, ...KIT],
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
    .fans {
      max-width: 560px;
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .fan-list {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .fan-list li {
      display: inline-flex;
      align-items: center;
      gap: var(--sfl-gap);
      padding-left: var(--sfl-gap);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius-pill);
    }
    .new-fan {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--sfl-gap);
    }
    .new-fan .k-field {
      flex: 1 1 140px;
    }
  `,
  template: `
    <!-- First on the step: under the long text of the story nobody found them -->
    <sfl-wizard-tags
      *sflFeature="'FF_ADMIN_WIZARD_TAGS'"
      [class.k-changeable]="w.published() && !w.tagsLocked()"
    />
    <p class="lead">
      Optional. The story of the match: how it went, the moments, the mood.
      Public with the game, the first thing people read; goals and assists
      already go to the statistics.
    </p>
    <div
      class="k-field story"
      [class.k-changeable]="open()"
    >
      <label for="wz-description">Story of the game</label>
      <textarea
        id="wz-description"
        class="k-input"
        rows="14"
        placeholder="How it went, the moments, the mood"
        [attr.maxlength]="storyMax"
        [value]="w.game().description"
        [disabled]="w.additionsLocked()"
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
    <div
      class="k-field author"
      [class.k-changeable]="open()"
    >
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
        [disabled]="w.additionsLocked()"
        (valueChange)="w.setStoryAuthor($event)"
      />
      <span class="k-hint">
        A registered person of the site. Shown under the story on the game page
        as the first name, the first letter of the surname and the nickname.
      </span>
    </div>
    <div
      *sflFeature="'FF_PUBLIC_GAME_FANS'"
      class="k-field fans"
      [class.k-changeable]="open()"
      role="group"
      aria-labelledby="wz-fans-h"
    >
      <span
        class="k-label"
        id="wz-fans-h"
      >
        Fans (optional)
      </span>
      @if (w.fans().length) {
        <ul
          class="fan-list"
          data-wizard-fans
        >
          @for (f of w.fans(); track f.userId) {
            <li>
              <sfl-fan-mark />
              <span>
                <sfl-people-text
                  [text]="w.fanLabel(f)"
                  [people]="w.named()"
                />
              </span>
              &ngsp;
              <button
                sflBtn
                variant="ghost"
                size="sm"
                type="button"
                [attr.aria-label]="'Remove ' + w.fanLabel(f)"
                [disabled]="w.additionsLocked()"
                (click)="w.removeFan(f)"
              >
                ×
              </button>
            </li>
          }
        </ul>
      }
      <!-- Made again after each choice: the field is empty for the next fan -->
      @for (k of [picks()]; track k) {
        <sfl-select
          label="Add a fan"
          placeholder="Find a player or a person of the site"
          [options]="w.fanOptions()"
          [value]="null"
          [disabled]="w.additionsLocked()"
          (valueChange)="add($event)"
        />
      }
      @if (!newOpen()) {
        <button
          sflBtn
          variant="ghost"
          size="sm"
          type="button"
          class="new-fan-open"
          [disabled]="w.additionsLocked()"
          (click)="newOpen.set(true)"
        >
          + New fan
        </button>
      } @else {
        <form
          class="new-fan"
          aria-label="A new fan"
          (submit)="$event.preventDefault(); createFan()"
        >
          <div class="k-field">
            <label for="wz-fan-name">First name</label>
            <input
              id="wz-fan-name"
              class="k-input"
              autocomplete="off"
              [attr.maxlength]="nameMax"
              [value]="fanName()"
              [disabled]="w.additionsLocked() || saving()"
              (input)="fanName.set($any($event.target).value)"
            />
          </div>
          <div class="k-field">
            <label for="wz-fan-surname">Surname</label>
            <input
              id="wz-fan-surname"
              class="k-input"
              autocomplete="off"
              [attr.maxlength]="nameMax"
              [value]="fanSurname()"
              [disabled]="w.additionsLocked() || saving()"
              (input)="fanSurname.set($any($event.target).value)"
            />
          </div>
          <button
            sflBtn
            variant="secondary"
            type="submit"
            [disabled]="!fanReady() || w.additionsLocked() || saving()"
          >
            Add fan
          </button>
          <button
            sflBtn
            variant="ghost"
            type="button"
            (click)="closeNew()"
          >
            Cancel
          </button>
        </form>
      }
      <span class="k-hint">
        A player who does not play this game, a person of the site, or someone
        new: a new fan is written down once and found here next time. Public on
        the game page as the first name and the first letter of the surname;
        fans count for nothing in the statistics.
      </span>
    </div>
  `,
})
export class WizardStoryStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly storyMax = STORY_MAX;
  /** A published game: these fields change without a revoke (S10.226). */
  protected readonly open = computed(
    () => this.w.published() && !this.w.additionsLocked(),
  );
  /** The length while typing, before the text reaches the store on change. */
  protected readonly typed = signal<number | null>(null);
  protected readonly length = computed(
    () => this.typed() ?? (this.w.game().description ?? '').length,
  );

  protected readonly nameMax = FAN_NAME_MAX;
  /** Grows with each chosen fan: the search field is made again, empty. */
  protected readonly picks = signal(0);
  protected readonly fanName = signal('');
  protected readonly fanSurname = signal('');
  protected readonly saving = signal(false);
  /** The form of a new fan is shown on demand. */
  protected readonly newOpen = signal(false);
  protected readonly fanReady = computed(
    () => !!this.fanName().trim() && !!this.fanSurname().trim(),
  );

  constructor() {
    this.w.loadStoryAuthors();
    if (inject(FeatureService).isOn('FF_PUBLIC_GAME_FANS'))
      this.w.loadFanOptions();
  }

  protected add(option: string | null) {
    this.w.addFan(option);
    this.picks.update(n => n + 1);
  }

  protected closeNew() {
    this.newOpen.set(false);
    this.fanName.set('');
    this.fanSurname.set('');
  }

  protected createFan() {
    if (!this.fanReady() || this.saving()) return;
    this.saving.set(true);
    this.w.createFan(
      { name: this.fanName().trim(), surname: this.fanSurname().trim() },
      ok => {
        this.saving.set(false);
        if (ok) this.closeNew();
      },
    );
  }
}
