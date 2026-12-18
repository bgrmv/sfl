import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { REVIEW_NOTE_MAX } from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import { WizardState } from '../../model/wizard.state';

/** A step of the arrows; with Shift, four. */
const STEP = 16;
/** The least size of the panel; the styles keep the same. */
const MIN_W = 240;
const MIN_H = 140;
/** The panel folded to its title bar stays folded across the steps and the visits. */
const FOLDED_KEY = 'sfl.wizard.reviewFolded';

/**
 * The story of the game (S10.39): in place on the game step, and on the steps 2 to 5 a panel
 * floating over the page, so the writer keeps notes while filling the teams, the statistics
 * and the order. The panel has no close, it folds to its title bar like a window; it moves freely by its handle (the pointer, or the
 * arrows on the focused handle) and changes its size by the top left corner (its own handle,
 * the bottom right corner stays) or by the bottom right one of the browser, never leaving the
 * screen.
 * It lives in the frame of the wizard, not in a step, so the place and the size stay while the
 * steps 2 to 5 change.
 */
@Component({
  selector: 'sfl-wizard-story',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.floating]': 'floating()',
    '[class.folded]': 'floating() && folded()',
    '[attr.role]': "floating() ? 'complementary' : null",
    '[attr.aria-label]': "floating() ? 'Review of the round' : null",
    '[style.left.px]': 'floating() ? pos()?.x : null',
    '[style.top.px]': 'floating() ? pos()?.y : null',
    '[style.width.px]': 'floating() ? size()?.w : null',
    '[style.height.px]': 'floating() && !folded() ? size()?.h : null',
    '(window:resize)': 'keepInside()',
  },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    :host(.floating) {
      position: fixed;
      right: var(--sfl-gap);
      bottom: var(--sfl-gap);
      z-index: 50;
      box-sizing: border-box;
      width: 360px;
      min-width: 240px;
      max-width: calc(100vw - 32px);
      height: 220px;
      min-height: 140px;
      max-height: 70vh;
      padding: 10px var(--sfl-gap) var(--sfl-gap);
      overflow: hidden;
      resize: both;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2, var(--sfl-surface));
      box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
    }
    :host(.floating.folded) {
      height: auto;
      min-height: 0;
      padding-bottom: 10px;
      resize: none;
    }
    .fold {
      flex: none;
      display: inline-grid;
      place-content: center;
      width: 32px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-muted);
      font: inherit;
      font-size: var(--sfl-fs-h3);
      line-height: 1;
      cursor: pointer;
    }
    .fold:hover,
    .fold:focus-visible {
      background: var(--sfl-chip);
      color: var(--sfl-text);
    }
    @media (max-width: 599px) {
      :host(.floating) {
        width: calc(100vw - 32px);
        height: 160px;
      }
    }
    .corner {
      position: absolute;
      top: 0;
      left: 0;
      width: 14px;
      height: 14px;
      padding: 0;
      border: 0;
      border-top-left-radius: var(--sfl-radius);
      background: linear-gradient(
        135deg,
        var(--sfl-muted) 0 2px,
        transparent 2px 5px,
        var(--sfl-muted) 5px 7px,
        transparent 7px
      );
      opacity: 0.6;
      cursor: nwse-resize;
      touch-action: none;
    }
    .corner:hover,
    .corner:focus-visible {
      opacity: 1;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .grip {
      flex: none;
      display: inline-grid;
      place-content: center;
      width: 32px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: var(--sfl-muted);
      cursor: grab;
      touch-action: none;
    }
    .grip:hover,
    .grip:focus-visible {
      background: var(--sfl-chip);
      color: var(--sfl-text);
    }
    :host(.dragging) .grip {
      cursor: grabbing;
    }
    :host(.dragging) {
      user-select: none;
    }
    .head {
      flex: 1 1 auto;
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    textarea {
      box-sizing: border-box;
      width: 100%;
    }
    :host(.floating) textarea {
      flex: 1 1 auto;
      min-height: 0;
      resize: none;
    }
    .k-hint {
      margin: 0;
    }
  `,
  template: `
    @if (floating() && !folded()) {
      <button
        class="corner"
        type="button"
        aria-label="Resize the story panel from the top left corner"
        aria-roledescription="resize handle"
        title="Drag to resize, or use the arrows"
        (pointerdown)="grab($event, 'size')"
        (pointermove)="drag($event)"
        (pointerup)="drop()"
        (pointercancel)="drop()"
        (keydown)="nudge($event, 'size')"
      ></button>
    }
    @if (floating()) {
      <div class="bar">
        <button
          class="grip"
          type="button"
          aria-label="Move the story panel"
          aria-roledescription="drag handle"
          title="Drag, or use the arrows"
          (pointerdown)="grab($event, 'move')"
          (pointermove)="drag($event)"
          (pointerup)="drop()"
          (pointercancel)="drop()"
          (keydown)="nudge($event, 'move')"
        >
          <sfl-icon
            name="move"
            [size]="16"
          />
        </button>
        @if (folded()) {
          <span
            class="head"
            (dblclick)="toggleFold()"
          >
            Review of the round
          </span>
        } @else {
          <label
            class="head"
            [for]="boxId()"
            (dblclick)="toggleFold()"
          >
            Review of the round · the source while you fill the steps
          </label>
        }
        <button
          class="fold"
          type="button"
          [attr.aria-expanded]="!folded()"
          [attr.aria-label]="
            folded() ? 'Open the review panel' : 'Fold the review panel'
          "
          [title]="folded() ? 'Open' : 'Fold to the title bar'"
          (click)="toggleFold()"
        >
          {{ folded() ? '▢' : '–' }}
        </button>
      </div>
    } @else {
      <label [for]="boxId()">
        Review on sport.kornatovsky.lv: the whole text (optional)
      </label>
    }
    @if (!floating() || !folded()) {
      <textarea
        class="k-input"
        [attr.maxlength]="max"
        [id]="boxId()"
        [rows]="floating() ? 4 : 3"
        [value]="w.game().kornatovskyNote"
        [disabled]="w.locked()"
        (input)="typed.set($any($event.target).value.length)"
        (change)="
          typed.set(null);
          w.setText('kornatovskyNote', $any($event.target).value)
        "
      ></textarea>
      <span class="k-hint">
        {{ length() }} / {{ max }}. Paste the page as it is; public with the
        game.
      </span>
    }
  `,
})
export class WizardStoryComponent {
  protected readonly w = inject(WizardState);
  protected readonly max = REVIEW_NOTE_MAX;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** On the steps 2 to 5: the panel over the page. */
  readonly floating = input(false);
  protected readonly boxId = computed(() =>
    this.floating() ? 'wz-story-float' : 'wz-review',
  );
  /** The length while typing, before the text reaches the store on change. */
  protected readonly typed = signal<number | null>(null);
  protected readonly length = computed(
    () => this.typed() ?? this.w.game().kornatovskyNote.length,
  );

  /** Folded to the title bar, like a window; kept in the browser. */
  protected readonly folded = signal(readFolded());
  protected toggleFold() {
    const next = !this.folded();
    // Folded, the bar keeps the bottom edge of the panel, as a window does
    const bottom = this.rect().bottom;
    this.folded.set(next);
    try {
      localStorage.setItem(FOLDED_KEY, next ? '1' : '0');
    } catch {
      // storage off: the fold lives until the page is left
    }
    afterNextRender(
      () => {
        const at = this.pos();
        if (!at) return;
        if (next) this.place(at.x, bottom - this.rect().height);
        // Opened near the bottom, the whole panel is brought back on the screen
        else this.keepInside();
      },
      { injector: this.injector },
    );
  }

  /** The top left corner on the screen; null until the panel is drawn (then it is at the corner). */
  protected readonly pos = signal<{ x: number; y: number } | null>(null);
  /** The size set by the top left corner; null while the styles (or the browser corner) set it. */
  protected readonly size = signal<{ w: number; h: number } | null>(null);
  /** What the pointer does while pressed: where it holds the panel, the corner that stays. */
  private hold: {
    what: 'move' | 'size';
    dx: number;
    dy: number;
    right: number;
    bottom: number;
  } | null = null;

  constructor() {
    afterNextRender(() => {
      if (!this.floating()) return;
      // From the corner of the styles to left and top: the corner of the size stays under the pointer
      const r = this.rect();
      this.pos.set({ x: r.left, y: r.top });
    });
  }

  protected grab(e: PointerEvent, what: 'move' | 'size') {
    if (e.button !== 0) return;
    const r = this.rect();
    const at = this.pos() ?? { x: r.left, y: r.top };
    this.hold = {
      what,
      dx: e.clientX - at.x,
      dy: e.clientY - at.y,
      right: at.x + r.width,
      bottom: at.y + r.height,
    };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.host.nativeElement.classList.add('dragging');
    e.preventDefault();
  }
  protected drag(e: PointerEvent) {
    const h = this.hold;
    if (!h) return;
    const x = e.clientX - h.dx;
    const y = e.clientY - h.dy;
    if (h.what === 'move') this.place(x, y);
    else this.stretch(x, y, h.right, h.bottom);
  }
  protected drop() {
    this.hold = null;
    this.host.nativeElement.classList.remove('dragging');
  }
  /** The arrows on a handle: move the panel, or move its top left corner. */
  protected nudge(e: KeyboardEvent, what: 'move' | 'size') {
    const by = e.shiftKey ? STEP * 4 : STEP;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-by, 0],
      ArrowRight: [by, 0],
      ArrowUp: [0, -by],
      ArrowDown: [0, by],
    };
    const d = arrows[e.key];
    if (!d) return;
    e.preventDefault();
    const r = this.rect();
    const at = this.pos() ?? { x: r.left, y: r.top };
    if (what === 'move') this.place(at.x + d[0], at.y + d[1]);
    else
      this.stretch(at.x + d[0], at.y + d[1], at.x + r.width, at.y + r.height);
  }
  /** A smaller window keeps the panel on the screen. */
  protected keepInside() {
    const at = this.pos();
    if (at) this.place(at.x, at.y);
  }
  private rect() {
    return this.host.nativeElement.getBoundingClientRect();
  }
  private place(x: number, y: number) {
    const r = this.rect();
    const maxX = Math.max(0, window.innerWidth - r.width);
    const maxY = Math.max(0, window.innerHeight - r.height);
    this.pos.set({
      x: Math.round(Math.min(Math.max(0, x), maxX)),
      y: Math.round(Math.min(Math.max(0, y), maxY)),
    });
  }
  /** The top left corner goes to x, y; the bottom right one stays at right, bottom. */
  private stretch(x: number, y: number, right: number, bottom: number) {
    const clamp = (v: number, min: number, max: number) =>
      Math.round(Math.min(Math.max(v, min), Math.max(min, max)));
    const w = clamp(right - x, MIN_W, right);
    const h = clamp(
      bottom - y,
      MIN_H,
      Math.min(bottom, window.innerHeight * 0.7),
    );
    this.size.set({ w, h });
    this.pos.set({ x: right - w, y: bottom - h });
  }
}

function readFolded() {
  try {
    return localStorage.getItem(FOLDED_KEY) === '1';
  } catch {
    return false;
  }
}
