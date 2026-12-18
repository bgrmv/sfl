import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { STORY_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';
import { WizardStoryComponent } from './wizard-story';

@Component({
  selector: 'sfl-wizard-game-step',
  imports: [RouterLink, WizardStoryComponent, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* ---- step 1: game */
    .wz-block {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
      margin-bottom: var(--sfl-gap);
    }
    .wz-from {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--sfl-gap);
      max-width: 640px;
    }
    .wz-tile {
      box-sizing: border-box;
      min-height: 72px;
      padding: var(--sfl-gap);
      background: var(--sfl-surface);
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .wz-big {
      font: 600 var(--sfl-fs-h2) / 1.1 var(--sfl-font-head);
      font-variant-numeric: tabular-nums;
    }
    .wz-big.accent {
      color: var(--sfl-accent);
    }
    .wz-cap {
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .wz-season {
      position: relative;
    }
    .wz-season-btn {
      display: flex;
      width: 100%;
      height: 100%;
      align-items: center;
      justify-content: space-between;
      gap: var(--sfl-gap);
      color: var(--sfl-text);
      text-align: left;
      font: inherit;
      cursor: pointer;
      border-color: var(--sfl-accent);
      animation: wz-pulse 2.4s ease-out infinite;
    }
    .wz-season-btn[aria-expanded='true'] {
      animation: none;
      background: var(--sfl-surface-2);
    }
    .wz-season-btn:focus-visible {
      outline: 2px solid var(--sfl-accent);
      outline-offset: 2px;
    }
    @keyframes wz-pulse {
      0% {
        box-shadow: 0 0 0 0
          color-mix(in srgb, var(--sfl-accent) 60%, transparent);
      }
      70% {
        box-shadow: 0 0 0 8px transparent;
      }
      100% {
        box-shadow: 0 0 0 0 transparent;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .wz-season-btn {
        animation: none;
      }
    }
    .wz-pop {
      position: absolute;
      z-index: 10;
      top: calc(100% + 6px);
      left: 0;
      width: max(100%, 320px);
      max-width: calc(100vw - 32px);
      box-shadow: 0 12px 32px rgb(0 0 0 / 50%);
    }
    .wz-game {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap-lg);
      align-items: flex-start;
    }
    .wz-game > * {
      flex: 1 1 300px;
      min-width: 0;
      max-width: 420px;
    }
    .wz-side {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .wz-error {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      color: var(--sfl-neg);
    }
    .wz-skip {
      display: flex;
      gap: var(--sfl-gap);
      align-items: flex-start;
      padding: var(--sfl-gap);
      border: 1px dashed var(--sfl-chip);
      border-radius: var(--sfl-radius);
      cursor: pointer;
    }
    .wz-skip:hover {
      border-color: var(--sfl-muted);
    }
    .wz-rare .wz-skip.on {
      border: 2px solid var(--sfl-accent);
      background: var(--sfl-dune);
    }
    .wz-rare {
      margin-top: var(--sfl-gap-lg);
      padding-top: var(--sfl-gap-lg);
      border-top: 1px solid var(--sfl-border);
    }
    .wz-rare .wz-skip {
      max-width: 860px;
      border: 2px dashed var(--sfl-chip);
    }
    .wz-skip b {
      display: block;
      font: 600 var(--sfl-fs-h3) var(--sfl-font-head);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .wz-skip span {
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
    .wz-skip.on b {
      color: var(--sfl-accent);
    }
    @keyframes wz-pop {
      from {
        transform: scale(0);
      }
      70% {
        transform: scale(1.25);
      }
      to {
        transform: scale(1);
      }
    }
  `,
  template: `
    <section
      class="wz-block"
      aria-labelledby="wz-from-h"
    >
      <h3
        id="wz-from-h"
        class="k-visually-hidden"
      >
        From the date
      </h3>
      <div
        class="wz-from"
        aria-live="polite"
      >
        <div class="wz-tile">
          <div
            id="wz-number"
            class="wz-big accent"
          >
            {{ w.game().number || '—' }}
          </div>
          <div class="wz-cap">Game of {{ w.weeks() }}</div>
        </div>
        <div
          class="wz-season"
          (focusout)="w.closeSeason($event)"
        >
          <button
            id="wz-season"
            type="button"
            class="wz-tile wz-season-btn"
            aria-haspopup="listbox"
            (keydown.escape)="w.seasonOpen.set(false)"
            [attr.aria-expanded]="w.seasonOpen()"
            aria-label="Season, change"
            (click)="w.seasonOpen.set(!w.seasonOpen())"
          >
            <span>
              <span class="wz-big">
                {{ w.game().season ? w.seasonName(w.game().season) : '—' }}
              </span>
              <span class="wz-cap">· Season</span>
            </span>
            <sfl-icon
              name="calendar"
              [size]="18"
            />
          </button>
          @if (w.seasonOpen()) {
            <sfl-season-list
              class="wz-pop"
              (keydown.escape)="w.seasonOpen.set(false)"
              [seasons]="w.seasonChoices"
              [value]="w.game().season || null"
              (valueChange)="w.setSeason($event); w.seasonOpen.set(false)"
            />
          }
        </div>
        <div class="wz-tile">
          <div class="wz-big">{{ w.dayText() }}</div>
          <div class="wz-cap">Saturday</div>
        </div>
      </div>
      <p class="k-hint">
        The game number and the season come from the date: a season starts on
        the first Saturday after 1 December and is named by both of its years.
        The season is changed rarely: press its card.
      </p>
    </section>
    <div class="wz-game">
      <section aria-labelledby="wz-date-h">
        <h3
          id="wz-date-h"
          class="k-visually-hidden"
        >
          Date · Saturdays only
        </h3>
        <sfl-saturday-picker
          [value]="w.pickedDay()"
          [taken]="w.takenDays()"
          (valueChange)="w.setDay($event)"
        />
        @if (w.takenGame(); as t) {
          <p
            class="k-hint wz-error"
            role="alert"
            data-taken-day
          >
            Game {{ t.number }} of {{ w.seasonName(t.season) }} is already saved
            on this Saturday. Pick another day or
            <a [routerLink]="['/admin/wizard', t.season, t.number]">open it</a>
            .
          </p>
        }
        @if (w.badDate()) {
          <p
            class="k-hint wz-error"
            role="alert"
          >
            The saved date is not a Saturday. Pick a game day.
          </p>
        }
      </section>
      <div class="wz-side">
        <div class="k-field">
          <label for="wz-link">
            Review on sport.kornatovsky.lv: link (optional)
          </label>
          <input
            id="wz-link"
            class="k-input"
            type="url"
            placeholder="https://sport.kornatovsky.lv/…"
            [value]="w.game().kornatovskyLink"
            [attr.aria-invalid]="w.linkProblem() ? 'true' : null"
            [attr.aria-describedby]="w.linkProblem() ? 'wz-link-error' : null"
            (change)="w.setText('kornatovskyLink', $any($event.target).value)"
          />
          @if (w.linkProblem(); as problem) {
            <span
              id="wz-link-error"
              class="k-hint wz-error"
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
        <sfl-wizard-story class="k-field" />
        <div class="k-field">
          <label for="wz-description">Story of the game (optional)</label>
          <textarea
            id="wz-description"
            class="k-input"
            rows="3"
            [attr.maxlength]="storyMax"
            [value]="w.game().description"
            [disabled]="w.locked()"
            (change)="w.setText('description', $any($event.target).value)"
          ></textarea>
          <span class="k-hint">
            Emotions or a text commentary. Goals and assists go to the
            statistics. Public with the game.
          </span>
        </div>
      </div>
    </div>
    <section
      class="wz-rare"
      aria-label="A week without a game"
    >
      <label
        class="wz-skip"
        [class.on]="w.skipped()"
      >
        <input
          id="wz-skipped"
          class="k-box"
          type="checkbox"
          [checked]="w.skipped()"
          (change)="w.setSkipped($any($event.target).checked)"
        />
        <span>
          <b>No game this week</b>
          Skipped: no squads, outside every rating. The week keeps its number.
        </span>
      </label>
    </section>
  `,
})
export class WizardGameStepComponent {
  protected readonly w = inject(WizardState);
  protected readonly storyMax = STORY_MAX;
}
