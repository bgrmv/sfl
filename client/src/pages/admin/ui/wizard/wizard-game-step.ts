import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { type GameLook, REVIEW_NOTE_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardStoryComponent } from './wizard-story';

@Component({
  selector: 'sfl-wizard-game-step',
  imports: [RouterLink, WizardStoryComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* ---- step 1: game. Two columns on the whole width: the date on the left, the texts on the
       right; one column on a narrow screen (S10.128) */
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap-lg);
      container-type: inline-size;
    }
    .g-grid {
      display: grid;
      grid-template-columns: 340px minmax(0, 1fr);
      gap: var(--sfl-gap-lg);
      align-items: start;
    }
    @container (max-width: 760px) {
      .g-grid {
        grid-template-columns: minmax(0, 1fr);
      }
    }
    .g-col {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      min-width: 0;
    }
    .g-h {
      margin: 0;
      font-size: var(--sfl-fs-label);
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    /* What the date gives: the number of the game and the day, in one line */
    .g-sum {
      display: flex;
      gap: var(--sfl-gap);
      align-items: center;
      padding: 10px 12px;
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .g-no {
      min-width: 1.6em;
      font: 600 var(--sfl-fs-h2) / 1 var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
      color: var(--sfl-accent);
      text-align: center;
    }
    .g-sum-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .g-sum-text b {
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
    }
    .g-sum-text span {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    /* A problem of the date: one block, the text and the link flow as a sentence */
    .g-alert {
      display: flex;
      gap: 8px;
      align-items: flex-start;
      margin: 0;
      padding: 10px 12px;
      font-size: var(--sfl-fs-sm);
      line-height: 1.45;
      color: var(--sfl-text);
      background: color-mix(in srgb, var(--sfl-neg) 12%, transparent);
      border: 1px solid color-mix(in srgb, var(--sfl-neg) 45%, transparent);
      border-radius: var(--sfl-radius);
    }
    .g-alert sfl-icon {
      flex: none;
      margin-top: 2px;
      color: var(--sfl-neg);
    }
    .g-alert a {
      color: var(--sfl-accent);
      font-weight: 600;
      white-space: nowrap;
    }
    /* A block of the right column: a light frame with a small heading */
    .g-card {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      padding: var(--sfl-gap);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .g-lock {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .g-card textarea {
      box-sizing: border-box;
      width: 100%;
    }
    .g-error {
      display: flex;
      gap: 6px;
      align-items: center;
      color: var(--sfl-neg);
    }
    .g-kind {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
      gap: 8px var(--sfl-gap);
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .g-kind legend {
      margin-bottom: 8px;
      padding: 0;
    }
    .g-kind label {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      padding: 10px 12px;
      font-size: var(--sfl-fs-sm);
      color: var(--sfl-muted);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      cursor: pointer;
    }
    .g-kind label.on {
      border-color: var(--sfl-accent);
    }
    .g-kind:disabled label {
      cursor: not-allowed;
    }
    .g-kind input {
      flex: none;
      margin-top: 3px;
      accent-color: var(--sfl-accent);
    }
    .g-kind b {
      display: block;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      color: var(--sfl-text);
    }
    /* A week without a game: rare, a quiet line at the end */
    .g-skip {
      display: flex;
      gap: var(--sfl-gap);
      align-items: center;
      padding: 10px 12px;
      border: 1px dashed var(--sfl-chip);
      border-radius: var(--sfl-radius);
      cursor: pointer;
    }
    .g-skip:hover {
      border-color: var(--sfl-muted);
    }
    .g-skip.on {
      border: 1px solid var(--sfl-accent);
      background: var(--sfl-dune);
    }
    .g-skip b {
      font: 600 var(--sfl-fs-body) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .g-skip.on b {
      color: var(--sfl-accent);
    }
    .g-skip span {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .g-look select {
      max-width: 360px;
    }
  `,
  template: `
    @if (w.friendlyOn()) {
      <div data-kind>
        <fieldset
          class="g-kind"
          [disabled]="!w.kindOpen()"
        >
          <legend class="g-h">Kind of the game</legend>
          @for (k of kinds; track k.key) {
            <label [class.on]="(k.key === 'friendly') === w.friendly()">
              <input
                type="radio"
                name="wz-kind"
                [value]="k.key"
                [checked]="(k.key === 'friendly') === w.friendly()"
                (change)="w.setKind(k.key)"
              />
              <span>
                <b>{{ k.name }}</b>
                {{ k.text }}
              </span>
            </label>
          }
        </fieldset>
        @if (w.game().id) {
          <p class="k-hint">
            The kind was chosen when the game was created and does not change:
            the league counts one and not the other.
          </p>
        }
      </div>
    }
    <div class="g-grid">
      <section
        class="g-col"
        aria-labelledby="wz-date-h"
      >
        <h3
          id="wz-date-h"
          class="g-h"
        >
          Date · {{ w.seasonName(w.game().season || w.working.season()) }}
        </h3>
        <div
          class="g-sum"
          aria-live="polite"
        >
          <span
            id="wz-number"
            class="g-no"
          >
            @if (w.friendly()) {
              <sfl-icon
                name="calendar"
                [size]="22"
              />
            } @else {
              {{ w.game().number || '—' }}
            }
          </span>
          <span class="g-sum-text">
            <b>{{ w.dayText() }}</b>
            <span>
              @if (w.friendly()) {
                Friendly game · the day stands instead of a number
              } @else {
                Game of {{ w.weeks() }} · the number comes from the date
              }
            </span>
          </span>
        </div>
        <fieldset
          class="g-lock"
          [disabled]="w.locked()"
        >
          <sfl-saturday-picker
            [season]="w.game().season || w.working.season()"
            [value]="w.pickedDay()"
            [taken]="w.takenDays()"
            [anyDay]="w.friendly()"
            (valueChange)="w.setDay($event)"
          />
        </fieldset>
        @if (w.onSaturday()) {
          <p
            class="k-hint"
            role="status"
            data-saturday
          >
            It is a day of a league game. A friendly game can stand beside it.
          </p>
        }
        @if (w.takenGame(); as t) {
          <p
            class="g-alert"
            role="alert"
            data-taken-day
          >
            <sfl-icon
              name="warn"
              [size]="16"
            />
            <span>
              @if (w.friendly()) {
                A friendly game is already saved on this day.
              } @else {
                Game {{ t.number }} of {{ w.seasonName(t.season) }} is already
                saved on this Saturday.
              }
              Pick another day or
              <a [routerLink]="['/admin/wizard', t.season, t.number] | sflPage">
                open it
              </a>
              .
            </span>
          </p>
        }
        @if (w.badDate()) {
          <p
            class="g-alert"
            role="alert"
          >
            <sfl-icon
              name="warn"
              [size]="16"
            />
            <span>The saved date is not a Saturday. Pick a game day.</span>
          </p>
        }
      </section>
      <div class="g-col">
        <section
          class="g-card"
          [class.k-changeable]="w.isChangeable(0)"
          aria-label="Note for the staff"
        >
          <sfl-wizard-story class="k-field" />
        </section>
        <section
          class="g-card wz-extra"
          [class.k-changeable]="w.isChangeable(0)"
          role="group"
          aria-labelledby="wz-extra-h"
        >
          <h3
            id="wz-extra-h"
            class="g-h"
          >
            Round review · sport.kornatovsky.lv
          </h3>
          <div class="k-field">
            <label for="wz-link">Link (optional)</label>
            <input
              id="wz-link"
              class="k-input"
              type="url"
              placeholder="https://sport.kornatovsky.lv/…"
              [value]="w.game().kornatovskyLink"
              [disabled]="w.additionsLocked()"
              [attr.aria-invalid]="w.linkProblem() ? 'true' : null"
              [attr.aria-describedby]="w.linkProblem() ? 'wz-link-error' : null"
              (change)="w.setText('kornatovskyLink', $any($event.target).value)"
            />
            @if (w.linkProblem(); as problem) {
              <span
                id="wz-link-error"
                class="k-hint g-error"
                role="alert"
              >
                <sfl-icon
                  name="warn"
                  [size]="14"
                />
                {{ problem }}
              </span>
            }
          </div>
          <div class="k-field">
            <label for="wz-review">The whole text (optional)</label>
            <textarea
              id="wz-review"
              class="k-input"
              rows="4"
              [attr.maxlength]="reviewMax"
              [value]="w.game().kornatovskyNote"
              [disabled]="w.additionsLocked()"
              (change)="w.setText('kornatovskyNote', $any($event.target).value)"
            ></textarea>
            <span class="k-hint">
              Paste the page as it is; public with the game.
            </span>
          </div>
        </section>
      </div>
    </div>
    <div
      *sflFeature="'FF_ADMIN_WIZARD_LOOK'"
      class="k-field g-look"
      [class.k-changeable]="w.published() && !w.additionsLocked()"
    >
      <label for="wz-look">Look of the game</label>
      <select
        id="wz-look"
        class="k-input"
        [disabled]="w.additionsLocked()"
        (change)="w.setLook($any($event.target).value)"
      >
        @for (l of looks; track l.key) {
          <option
            [value]="l.key"
            [selected]="l.key === (w.game().look ?? 'plain')"
          >
            {{ l.name }}
          </option>
        }
      </select>
      <span class="k-hint">
        How the card in Games and the score on the page are dressed. It changes
        no number, and a published game takes it without a revoke.
      </span>
    </div>
    @if (!w.friendly()) {
      <label
        class="g-skip"
        [class.on]="w.skipped()"
      >
        <input
          id="wz-skipped"
          class="k-box"
          type="checkbox"
          [checked]="w.skipped()"
          [disabled]="w.locked()"
          (change)="w.setSkipped($any($event.target).checked)"
        />
        <b>No game this week</b>
        <span>
          Skipped: no squads, outside every rating. The week keeps its number.
        </span>
      </label>
    }
  `,
})
export class WizardGameStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly looks: { key: GameLook; name: string }[] = [
    { key: 'plain', name: 'Plain' },
    { key: 'new-year', name: 'New Year: frost' },
  ];
  protected readonly kinds = [
    {
      key: 'league',
      name: 'League game',
      text: 'A Saturday; counts in the rating and the statistics.',
    },
    {
      key: 'friendly',
      name: 'Friendly game',
      text: 'Any day; stands in Games and counts for nothing.',
    },
  ] as const;
  protected readonly reviewMax = REVIEW_NOTE_MAX;
}
