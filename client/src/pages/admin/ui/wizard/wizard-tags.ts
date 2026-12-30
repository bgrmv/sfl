import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TagEditorComponent } from '../tag-editor.component';
import { injectNotifier } from '@shared/store/inject-notifier';
import { KIT } from '@shared/ui/kit';
import { tagPrompt } from '../../model/wizard-tags';
import { WizardState } from '../../model/wizard.state';

/**
 * The tags of the game on the step Story (S14.3): the facts and the review go to a chat by hand,
 * its answer comes back by commas and is checked against the tags of the league. The site sends
 * nothing anywhere itself. Optional: the game is confirmed without tags too.
 */
@Component({
  selector: 'sfl-wizard-tags',
  imports: [TagEditorComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-pad-card);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
    }
    h3 {
      margin: 0;
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <h3 class="k-label">Tags (optional) · {{ w.tagIds().length }}</h3>
    <p class="k-hint">
      Copy the facts for a chat, paste its answer below, tick what fits. Or
      write the tags yourself.
    </p>
    @if (w.store.gameId(); as id) {
      <sfl-tag-editor
        kind="games"
        [recordId]="id"
        [tagIds]="w.tagIds()"
        [disabled]="w.tagsLocked()"
        (changed)="w.setTagIds(id, $event)"
      >
        <button
          sflBtn
          variant="ghost"
          type="button"
          (click)="copy()"
        >
          Copy for chat
        </button>
      </sfl-tag-editor>
      @if (manual(); as text) {
        <div class="k-field">
          <label for="wz-tag-prompt">
            The browser did not let the page copy: select the text and copy it
          </label>
          <textarea
            id="wz-tag-prompt"
            class="k-input"
            rows="6"
            readonly
            [value]="text"
            (focus)="$any($event.target).select()"
          ></textarea>
        </div>
      }
    } @else {
      <sfl-state
        title="The game is not saved yet"
        text="Tags are kept with a saved game."
      >
        <button
          sflBtn
          type="button"
          [disabled]="w.locked()"
          (click)="w.store.updateGame()"
        >
          Save the game
        </button>
      </sfl-state>
    }
  `,
})
export class WizardTagsComponent {
  protected readonly w = inject(WizardState);
  private readonly notify = injectNotifier();
  private readonly editor = viewChild(TagEditorComponent);
  /** The text itself when the clipboard is closed to the page. */
  protected readonly manual = signal('');

  protected async copy() {
    const text = this.prompt();
    try {
      await navigator.clipboard.writeText(text);
      this.manual.set('');
      this.notify.success('Copied: paste it into a chat');
    } catch {
      this.manual.set(text);
    }
  }

  private prompt() {
    const game = this.w.game();
    const { sides, score } = this.w.summary();
    const names = sides.map(side => this.w.teamName(side.id) || side.name);
    return tagPrompt(
      {
        season: game.season,
        number: game.number,
        teams: [names[0] ?? '', names[1] ?? ''],
        score,
        captains: this.w
          .rows()
          .filter(r => r.isCaptain)
          .map(r => this.w.nameOf(r.playerId)),
        rows: this.w.rows().map(r => ({
          name: this.w.nameOf(r.playerId),
          goals: r.goalsByFoot + r.goalsByHead + r.goalsByPenalty,
          byHead: r.goalsByHead,
          own: r.goalsByOwn ?? 0,
          assists: r.assists,
          mvp: r.isMVP,
        })),
        story: game.description ?? '',
        review: game.kornatovskyNote ?? '',
      },
      this.editor()?.known() ?? [],
    );
  }
}
