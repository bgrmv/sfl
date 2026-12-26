import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  type ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { IconComponent } from '@shared/ui/kit/icon';
import { GameNoteStore } from '../model/game-note.store';
import { dayText } from '@shared/lib/dates';

/** How far one press of an arrow key moves the window. */
const STEP = 24;
/** So much of the window stays on the screen, whatever the drag. */
const EDGE = 48;

/**
 * The note of the game being processed, over any page (S10.40). In its own place on the right the
 * page makes room for it (`--sfl-note-room`), so no field is covered; dragged, it lies where the
 * person put it. The grip moves with the pointer and with the arrow keys; Escape minimises.
 */
@Component({
  selector: 'sfl-floating-note',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .note {
      position: fixed;
      z-index: 70;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: 320px;
      max-width: calc(100vw - 2 * var(--sfl-gap));
      max-height: 60vh;
      border: 2px solid var(--sfl-accent);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface);
      box-shadow: 0 14px 40px rgb(0 0 0 / 55%);
    }
    .note.docked {
      top: calc(var(--sfl-shell-top, 0px) + var(--sfl-gap));
      right: var(--sfl-gap);
      max-height: calc(
        100vh - var(--sfl-shell-top, 0px) - 2 * var(--sfl-gap) - 84px
      );
    }
    .note.minimised {
      top: auto;
      right: auto;
      bottom: calc(var(--sfl-gap) + var(--sfl-shell-bottom, 0px));
      left: var(--sfl-gap);
      width: auto;
    }
    /* No room beside the page: a sheet at the bottom, over the toolbar of the wizard */
    @media (max-width: 1099px) {
      .note.docked:not(.minimised) {
        top: auto;
        right: var(--sfl-gap);
        bottom: calc(84px + env(safe-area-inset-bottom, 0px));
        max-height: 38vh;
      }
    }
    header {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 2px 4px;
      background: var(--sfl-fill);
      color: var(--sfl-on-fill);
    }
    h2 {
      flex: 1;
      margin: 0;
      font: 700 var(--sfl-fs-sm) var(--sfl-font-body);
    }
    button {
      display: inline-grid;
      place-content: center;
      flex: none;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: var(--sfl-radius);
      background: transparent;
      color: inherit;
      font: 700 18px/1 var(--sfl-font-body);
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--sfl-on-fill);
      outline-offset: -3px;
    }
    .grip {
      cursor: grab;
      touch-action: none;
    }
    .grip:active {
      cursor: grabbing;
    }
    .text {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 12px 14px;
      font-size: 14px;
      line-height: 1.6;
    }
    .text p {
      margin: 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .text:focus-visible {
      outline: 2px solid var(--sfl-text);
      outline-offset: -2px;
    }
    h3 {
      margin: 12px 0 4px;
      font-size: var(--sfl-fs-label);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--sfl-muted);
    }
    .hint {
      margin: 0;
      padding: 6px 14px;
      border-top: 1px solid var(--sfl-border);
      font-size: var(--sfl-fs-xs);
      color: var(--sfl-muted);
    }
  `,
  template: `
    @if (store.game(); as g) {
      <section
        #box
        class="note"
        role="dialog"
        [class.docked]="!store.place() || store.minimised()"
        [class.minimised]="store.minimised()"
        [style.left.px]="spot()?.x"
        [style.top.px]="spot()?.y"
        [attr.aria-label]="'Note · ' + day()"
        (keydown.escape)="minimise($event)"
      >
        <header>
          @if (!store.minimised()) {
            <button
              type="button"
              class="grip"
              aria-label="Move the note: drag it or press the arrow keys"
              title="Drag, or press the arrow keys"
              (pointerdown)="grab($event)"
              (keydown)="nudge($event)"
            >
              <sfl-icon
                name="grip"
                [size]="16"
              />
            </button>
          }
          <h2>Note · {{ day() }}</h2>
          @if (store.place() && !store.minimised()) {
            <button
              type="button"
              aria-label="Put the note back on the right"
              title="Back to the right"
              (click)="store.moveTo(null)"
            >
              <span aria-hidden="true">⇥</span>
            </button>
          }
          @if (store.minimised()) {
            <button
              type="button"
              data-note-restore
              aria-label="Open the note"
              title="Open"
              (click)="restore()"
            >
              <span aria-hidden="true">+</span>
            </button>
          } @else {
            <button
              type="button"
              aria-label="Minimise the note"
              title="Minimise (Esc)"
              (click)="minimise()"
            >
              <span aria-hidden="true">–</span>
            </button>
          }
          <button
            type="button"
            aria-label="Close the note"
            title="Close"
            (click)="close()"
          >
            <sfl-icon
              name="close"
              [size]="14"
            />
          </button>
        </header>
        @if (!store.minimised()) {
          <!-- Plain text: it is somebody else's page, pasted as it was -->
          <div
            #text
            class="text"
            tabindex="0"
            role="region"
            aria-label="Text of the note"
          >
            @if (g.note || !g.review) {
              <p [textContent]="g.note || 'This game has no note yet.'"></p>
            }
            @if (g.review) {
              <h3>Round review</h3>
              <p [textContent]="g.review"></p>
            }
          </div>
          <p class="hint">Only the staff sees it. Select a name to copy it.</p>
        }
      </section>
    }
  `,
})
export class FloatingNoteComponent {
  protected readonly store = inject(GameNoteStore);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  private readonly text = viewChild<ElementRef<HTMLElement>>('text');
  protected readonly day = computed(() =>
    dayText(this.store.game()?.day ?? '1980-01-05'),
  );
  /** Kept on the screen: the window may be smaller than when the note was dragged. */
  protected readonly spot = computed(() => {
    const place = this.store.place();
    if (!place || this.store.minimised()) return null;
    const { innerWidth, innerHeight } = this.document.defaultView!;
    return {
      x: Math.max(0, Math.min(place.x, innerWidth - EDGE * 2)),
      y: Math.max(0, Math.min(place.y, innerHeight - EDGE)),
    };
  });

  constructor() {
    const root = this.document.documentElement;
    effect(() =>
      root.toggleAttribute(
        'data-note-docked',
        !!this.store.game() && !this.store.minimised() && !this.store.place(),
      ),
    );
    inject(DestroyRef).onDestroy(() =>
      root.removeAttribute('data-note-docked'),
    );
    // Opened by the person now, not kept from before the page: the cursor goes to the text
    afterNextRender(() => {
      const asked =
        this.document.activeElement?.hasAttribute('data-note-button');
      if (asked) this.text()?.nativeElement.focus();
    });
  }

  protected minimise(event?: Event) {
    // The Escape of the note does not close what is under it
    event?.stopPropagation();
    this.store.minimise();
    this.focusNext('[data-note-restore]');
  }
  protected restore() {
    this.store.show();
    this.focusNext('.text');
  }
  protected close() {
    this.store.close();
    this.document.querySelector<HTMLElement>('[data-note-button]')?.focus();
  }
  private focusNext(selector: string) {
    afterNextRender(
      () =>
        this.box()?.nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector },
    );
  }

  protected nudge(event: KeyboardEvent) {
    const [dx, dy] =
      {
        ArrowLeft: [-STEP, 0],
        ArrowRight: [STEP, 0],
        ArrowUp: [0, -STEP],
        ArrowDown: [0, STEP],
      }[event.key] ?? [];
    if (dx === undefined || dy === undefined) return;
    event.preventDefault();
    const { left, top } = this.box()!.nativeElement.getBoundingClientRect();
    this.move(left + dx, top + dy);
  }

  protected grab(event: PointerEvent) {
    if (event.button !== 0) return;
    const { left, top } = this.box()!.nativeElement.getBoundingClientRect();
    const dx = event.clientX - left;
    const dy = event.clientY - top;
    const grip = event.currentTarget as HTMLElement;
    grip.setPointerCapture?.(event.pointerId);
    const move = (e: PointerEvent) => this.move(e.clientX - dx, e.clientY - dy);
    const drop = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', drop);
      grip.removeEventListener('pointercancel', drop);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', drop);
    grip.addEventListener('pointercancel', drop);
  }

  private move(x: number, y: number) {
    const { innerWidth, innerHeight } = this.document.defaultView!;
    this.store.moveTo({
      x: Math.round(Math.max(0, Math.min(x, innerWidth - EDGE * 2))),
      y: Math.round(Math.max(0, Math.min(y, innerHeight - EDGE))),
    });
  }
}
