import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { KIT } from '@shared/ui/kit';
import { WizardDock } from '../../model/wizard-dock';

/** A step of the arrows; with Shift, four. */
const STEP = 16;
/** The least size of the panel; the styles keep the same. */
const MIN_W = 240;
const MIN_H = 140;
/** Where a panel keeps its place, its size and its fold: `sfl.wizard.panel.<id>`. */
export const FLOAT_KEY = 'sfl.wizard.panel.';
/** The places of 1.45.0 were in the right corner: forgotten, the panels open on the left. */
const OLD_PLACE_KEY = 'sfl.wizard.float.';
/** The fold of the panels before the dock, read once. */
const OLD_FOLD_KEYS: Record<string, string> = {
  note: 'sfl.wizard.reviewFolded',
  todos: 'sfl.wizard.todoFolded',
};

interface Kept {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  folded?: boolean;
}

/**
 * A panel floating over the wizard (S10.81, S10.98, S10.99, S10.103), like a window of a desktop:
 * it has no close; it folds into an icon of the dock in the bottom left corner (`WizardDock`,
 * `sfl-wizard-dock`) and opens again where it was. It moves by its handle (the pointer, or the
 * arrows on the focused handle) and changes its size by its top left or bottom right corner,
 * never leaving the screen. It opens first in the bottom left corner, above the dock. The
 * panel pressed last is on top. The place, the size and the fold
 * are kept in the browser under `sfl.wizard.panel.<id>`. Every panel behaves the same.
 */
@Component({
  selector: 'sfl-wizard-float',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'complementary',
    '[attr.hidden]': 'folded() ? "" : null',
    '[attr.data-float]': 'id()',
    '[attr.data-tone]': 'tone()',
    '[attr.aria-label]': 'label()',
    '[style.--slot]': 'dock.slot(id())',
    '[style.z-index]': 'dock.z(id())',
    '[style.left.px]': 'pos()?.x',
    '[style.top.px]': 'pos()?.y',
    '[style.bottom]': 'pos() ? "auto" : null',
    '[style.width.px]': 'size()?.w',
    '[style.height.px]': 'size()?.h',
    '(window:resize)': 'keepInside()',
    '(pointerdown)': 'dock.front(id())',
    '(focusin)': 'dock.front(id())',
  },
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 6px;
      position: fixed;
      /* Until it is drawn: the bottom left corner above the dock (owner 2026-12-19), every next
         panel a slot higher and to the right */
      left: calc(
        var(--sfl-main-left, 0px) + var(--sfl-gap) + var(--slot, 0) * 24px
      );
      bottom: calc(var(--sfl-gap) + 54px + var(--slot, 0) * 24px);
      z-index: 50;
      box-sizing: border-box;
      width: 360px;
      min-width: 240px;
      max-width: calc(100vw - 32px);
      /* As high as its content until the person resizes it (owner 2026-12-19, S10.103) */
      height: auto;
      min-height: 0;
      max-height: 70vh;
      padding: 10px var(--sfl-gap) var(--sfl-gap);
      overflow: hidden;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2, var(--sfl-surface));
      box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
    }
    /* Folded: no frame on the screen, only its icon in the dock; the content stays alive */
    :host([hidden]) {
      display: none;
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
    /* A list: green when done or empty, red while open, yellow under the pointer (owner 2026-12-19) */
    :host([data-tone]) {
      border-width: 2px;
    }
    :host([data-tone='ok']) {
      border-color: var(--sfl-pos);
    }
    :host([data-tone='open']) {
      border-color: var(--sfl-neg);
    }
    :host([data-tone]:hover),
    :host([data-tone]:focus-within) {
      border-color: var(--sfl-accent);
    }
    @media (max-width: 599px) {
      :host {
        width: calc(100vw - 32px);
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
    .corner-br {
      top: auto;
      left: auto;
      right: 0;
      bottom: 0;
      border-radius: 0 0 var(--sfl-radius) 0;
      background: linear-gradient(
        315deg,
        var(--sfl-muted) 0 2px,
        transparent 2px 5px,
        var(--sfl-muted) 5px 7px,
        transparent 7px
      );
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
  `,
  template: `
    <button
      class="corner"
      type="button"
      [attr.aria-label]="'Resize the ' + name() + ' from the top left corner'"
      aria-roledescription="resize handle"
      title="Drag to resize, or use the arrows"
      (pointerdown)="grab($event, 'size')"
      (pointermove)="drag($event)"
      (pointerup)="drop()"
      (pointercancel)="drop()"
      (keydown)="nudge($event, 'size')"
    ></button>
    <div class="bar">
      <button
        class="grip"
        type="button"
        [attr.aria-label]="'Move the ' + name()"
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
      @if (labelFor()) {
        <label
          class="head"
          [for]="labelFor()"
          (dblclick)="minimize()"
        >
          {{ title() }}
        </label>
      } @else {
        <span
          class="head"
          (dblclick)="minimize()"
        >
          {{ title() }}
        </span>
      }
      <button
        class="fold"
        type="button"
        [attr.aria-label]="'Minimize the ' + foldName()"
        title="Minimize to the dock"
        (click)="minimize()"
      >
        –
      </button>
    </div>
    <ng-content />
    <button
      class="corner corner-br"
      type="button"
      [attr.aria-label]="
        'Resize the ' + name() + ' from the bottom right corner'
      "
      aria-roledescription="resize handle"
      title="Drag to resize, or use the arrows"
      (pointerdown)="grab($event, 'size-br')"
      (pointermove)="drag($event)"
      (pointerup)="drop()"
      (pointercancel)="drop()"
      (keydown)="nudge($event, 'size-br')"
    ></button>
  `,
})
export class WizardFloatComponent implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly dock = inject(WizardDock);
  /** The panel among the others: its key in the browser and in the dock. */
  readonly id = input.required<string>();
  /** The name in the labels of the handles: "Move the story panel". */
  readonly name = input.required<string>();
  /** The name in the labels of the fold and of its icon: "Minimize the to-do list". */
  readonly foldName = input.required<string>();
  /** The name of the region. */
  readonly label = input.required<string>();
  /** The title bar. */
  readonly title = input.required<string>();
  /** The title bar labels this field. */
  readonly labelFor = input<string | null>(null);
  /** The icon in the dock while folded. */
  readonly icon = input.required<string>();
  /** A number on the icon in the dock (the open items); null shows none. */
  readonly badge = input<number | null>(null);
  /** A dot on the icon in the dock: there is something inside. */
  readonly dot = input(false);
  /** A list: 'ok' done or empty (green frame), 'open' items left (red); none for a note. */
  readonly tone = input<'ok' | 'open' | null>(null);

  /** Folded into the dock; the dock opens it again. */
  protected readonly folded = signal(false);
  /** The top left corner on the screen; null until the panel is drawn (then it is at the corner). */
  protected readonly pos = signal<{ x: number; y: number } | null>(null);
  /** The size set by a corner; null while the styles set it (as high as the content). */
  protected readonly size = signal<{ w: number; h: number } | null>(null);
  /** What the pointer does while pressed: where it holds the panel, the corner that stays. */
  private hold: {
    what: 'move' | 'size' | 'size-br';
    dx: number;
    dy: number;
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null = null;

  constructor() {
    // The icon in the dock follows the badge and the dot of the panel
    effect(() => {
      const patch = { badge: this.badge(), dot: this.dot(), tone: this.tone() };
      untracked(() => this.dock.update(this.id(), patch));
    });
    // The dock folds and opens the panel: the panel follows it
    effect(() => {
      const folded = this.dock.panels().find(p => p.id === this.id())?.folded;
      if (folded === undefined || folded === untracked(this.folded)) return;
      untracked(() => this.follow(folded));
    });
  }

  ngOnInit() {
    const kept = readKept(this.id());
    this.folded.set(!!kept.folded);
    if (kept.w && kept.h) this.size.set({ w: kept.w, h: kept.h });
    this.dock.register({
      id: this.id(),
      name: this.foldName(),
      icon: this.icon(),
      badge: this.badge(),
      dot: this.dot(),
      tone: this.tone(),
      folded: !!kept.folded,
    });
    afterNextRender(
      () => {
        if (kept.x !== undefined && kept.y !== undefined)
          this.place(kept.x, kept.y);
        else if (!this.folded()) this.settle();
      },
      { injector: this.injector },
    );
  }
  ngOnDestroy() {
    this.dock.unregister(this.id());
  }

  protected minimize() {
    this.dock.minimize(this.id());
  }
  /** The dock folded or opened the panel. */
  private follow(folded: boolean) {
    this.folded.set(folded);
    this.keep();
    afterNextRender(
      () => {
        if (folded) {
          document
            .querySelector<HTMLElement>(`[data-dock="${this.id()}"]`)
            ?.focus();
          return;
        }
        if (this.pos()) this.keepInside();
        else this.settle();
        this.host.nativeElement.querySelector<HTMLElement>('.grip')?.focus();
      },
      { injector: this.injector },
    );
  }
  /** From the corner of the styles to left and top: the corners of the size stay under the pointer. */
  private settle() {
    const r = this.rect();
    if (r.width) this.pos.set({ x: r.left, y: r.top });
  }

  protected grab(e: PointerEvent, what: 'move' | 'size' | 'size-br') {
    if (e.button !== 0) return;
    const r = this.rect();
    const at = this.pos() ?? { x: r.left, y: r.top };
    const right = at.x + r.width;
    const bottom = at.y + r.height;
    const from = what === 'size-br' ? { x: right, y: bottom } : at;
    this.hold = {
      what,
      dx: e.clientX - from.x,
      dy: e.clientY - from.y,
      left: at.x,
      top: at.y,
      right,
      bottom,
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
    else if (h.what === 'size') this.stretch(x, y, h.right, h.bottom);
    else this.stretchFrom(h.left, h.top, x, y);
  }
  protected drop() {
    if (this.hold) this.keep();
    this.hold = null;
    this.host.nativeElement.classList.remove('dragging');
  }
  /** The arrows on a handle: move the panel, or move one of its corners. */
  protected nudge(e: KeyboardEvent, what: 'move' | 'size' | 'size-br') {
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
    else if (what === 'size')
      this.stretch(at.x + d[0], at.y + d[1], at.x + r.width, at.y + r.height);
    else
      this.stretchFrom(
        at.x,
        at.y,
        at.x + r.width + d[0],
        at.y + r.height + d[1],
      );
    this.keep();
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
    const w = clamp(right - x, MIN_W, right);
    const h = clamp(
      bottom - y,
      MIN_H,
      Math.min(bottom, window.innerHeight * 0.7),
    );
    this.size.set({ w, h });
    this.pos.set({ x: right - w, y: bottom - h });
  }
  /** The bottom right corner goes to right, bottom; the top left one stays at x, y. */
  private stretchFrom(x: number, y: number, right: number, bottom: number) {
    const w = clamp(right - x, MIN_W, window.innerWidth - x);
    const h = clamp(
      bottom - y,
      MIN_H,
      Math.min(window.innerHeight - y, window.innerHeight * 0.7),
    );
    this.size.set({ w, h });
    this.pos.set({ x, y });
  }
  /** The place, the size and the fold, for the next visit. */
  private keep() {
    const at = this.pos();
    const size = this.size();
    const kept: Kept = {
      ...(at ? { x: at.x, y: at.y } : {}),
      ...(size ? { w: size.w, h: size.h } : {}),
      folded: this.folded(),
    };
    try {
      localStorage.setItem(FLOAT_KEY + this.id(), JSON.stringify(kept));
    } catch {
      // storage off: the panel forgets when the page is left
    }
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.round(Math.min(Math.max(v, min), Math.max(min, max)));
}

/** What the browser kept of the panel; the fold of the old key is read once and forgotten. */
function readKept(id: string): Kept {
  try {
    const old = OLD_FOLD_KEYS[id];
    const oldFolded = old ? localStorage.getItem(old) : null;
    if (old) localStorage.removeItem(old);
    localStorage.removeItem(OLD_PLACE_KEY + id);
    const raw = localStorage.getItem(FLOAT_KEY + id);
    const kept = raw ? (JSON.parse(raw) as unknown) : {};
    const ok = kept && typeof kept === 'object' ? (kept as Kept) : {};
    const num = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    return {
      x: num(ok.x),
      y: num(ok.y),
      w: num(ok.w),
      h: num(ok.h),
      folded: oldFolded !== null ? oldFolded === '1' : ok.folded === true,
    };
  } catch {
    return {};
  }
}
