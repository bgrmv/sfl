import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
} from '@angular/core';
import { paragraphsOf, textPreview } from '@entities/game';
import {
  FanMarkComponent,
  MemorialRibbonComponent,
  PeopleTextComponent,
} from '@shared/ui/kit';
import { GAME_PAGE_TEXTS } from '../i18n';
import { authorText } from '@shared/i18n/league/author-text';

/** About six lines on a desktop: a longer story opens by the button. */
const PREVIEW = 400;

/** The story of a game (S10.39): plain text, its links are not active. */
@Component({
  selector: 'sfl-game-story',
  imports: [FanMarkComponent, MemorialRibbonComponent, PeopleTextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--sfl-gap);
    }
    p {
      margin: 0;
    }
    .text {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      min-width: 0;
      max-width: 34em;
      overflow-wrap: anywhere;
    }
    .text p {
      white-space: pre-line;
    }
    button {
      min-height: 32px;
      padding: 0;
      border: 0;
      background: none;
      font-family: inherit;
      cursor: pointer;
    }
    button:hover {
      text-decoration: underline;
    }
  `,
  template: `
    @if (author()) {
      <p
        class="k-hint"
        data-story-author
      >
        <sfl-people-text
          [text]="t().writtenBy(authorName())"
          [people]="people()"
        />
        @if (authorDeceased()) {
          <sfl-memorial-ribbon [size]="14" />
        }
        @if (authorFan()) {
          <sfl-fan-mark [size]="14" />
        }
      </p>
    }
    <div
      class="k-prose text"
      id="game-story"
      data-story
    >
      @for (paragraph of paragraphs(); track $index) {
        <p>{{ paragraph }}</p>
      }
    </div>
    @if (preview().cut) {
      <button
        class="k-link"
        type="button"
        aria-controls="game-story"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        {{ open() ? t().less : t().whole }}
      </button>
    }
  `,
})
export class GameStoryComponent {
  protected readonly t = GAME_PAGE_TEXTS;
  readonly text = input.required<string>();
  readonly author = input('');
  /** The player of the author, when he is one: the hint at the name (S10.95). */
  readonly authorPlayer = input<string>();
  readonly authorFan = input(false);
  readonly authorDeceased = input(false);

  protected readonly authorName = computed(() => authorText(this.author()));
  protected readonly people = computed(() => {
    const id = this.authorPlayer();
    return id ? [{ id, name: this.authorName() }] : [];
  });

  /** Another game on the same page starts closed. */
  protected readonly open = linkedSignal({
    source: this.text,
    computation: () => false,
  });
  protected readonly preview = computed(() =>
    textPreview(this.text(), PREVIEW),
  );
  protected readonly paragraphs = computed(() =>
    paragraphsOf(this.open() ? this.text() : this.preview().text),
  );
}
