import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { KIT, TopLayerDirective } from '@shared/ui/kit';
import type { MediaName } from '../lib/media-alt';

/** More than this do not fit in one column on a laptop. */
const COLUMN = 10;
const ROW = 34;

/**
 * How many players are marked on a photo; the mouse over it shows who, one under another with their
 * avatars (S15.29). For the eyes only: the words of the photo name them all, and a finger opens the
 * photo itself, where they are links.
 */
@Component({
  selector: 'sfl-marked-people',
  imports: [TopLayerDirective, ...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'aria-hidden': 'true',
    '(pointerenter)': 'enter($event)',
    '(pointerleave)': 'open.set(false)',
  },
  styles: `
    .mark {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: var(--sfl-radius);
      background: rgb(0 0 0 / 72%);
      color: #fff;
      font: 600 var(--sfl-fs-xs) / 1.3 var(--sfl-font-body);
    }
    /* The transparent padding bridges the gap: the pointer can move onto the tip */
    .tip {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: 6px 0;
      border: 0;
      background: none;
      overflow: visible;
    }
    .box {
      display: grid;
      grid-auto-flow: column;
      gap: 6px 16px;
      padding: 10px 12px;
      border: 1px solid var(--sfl-border);
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
      color: var(--sfl-text);
      font: 500 var(--sfl-fs-sm) / 1.4 var(--sfl-font-body);
      text-align: left;
    }
    .person {
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: nowrap;
    }
  `,
  template: `
    @if (people().length) {
      <span class="mark">
        <sfl-icon
          name="user"
          [size]="14"
        />
        {{ people().length }}
      </span>
      @if (open()) {
        <span
          sflTopLayer
          class="tip"
          [style.left.px]="at().left"
          [style.top.px]="at().top"
          [style.bottom.px]="at().bottom"
          (moved)="open.set(false)"
          (escaped)="open.set(false)"
        >
          <span
            class="box"
            [style.grid-template-rows]="'repeat(' + rows() + ', auto)'"
          >
            @for (p of people(); track p.id) {
              <span class="person">
                <sfl-avatar
                  [text]="p.letters ?? ''"
                  [src]="p.avatar ?? null"
                  [deceased]="!!p.deceased"
                  [size]="28"
                />
                {{ p.label }}
              </span>
            }
          </span>
        </span>
      }
    }
  `,
})
export class MarkedPeopleComponent {
  readonly people = input.required<readonly ({ id: string } & MediaName)[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);
  protected readonly at = signal<{
    left: number;
    top: number | null;
    bottom: number | null;
  }>({ left: 0, top: 0, bottom: null });

  protected rows() {
    const all = this.people().length;
    return all > COLUMN ? Math.ceil(all / 2) : all;
  }

  protected enter({ pointerType }: PointerEvent) {
    if (pointerType !== 'mouse') return;
    const r = this.host.nativeElement.getBoundingClientRect();
    const width = this.people().length > COLUMN ? 440 : 240;
    const above = r.top > this.rows() * ROW + 32;
    this.at.set({
      left: Math.max(8, Math.min(r.left, innerWidth - width - 8)),
      top: above ? null : r.bottom,
      bottom: above ? innerHeight - r.top : null,
    });
    this.open.set(true);
  }
}
