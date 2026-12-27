import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  type CropInput,
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
} from '@sfl/schemas';
import { KIT } from '@shared/ui/kit';
import {
  type CropChoice,
  cropOf,
  dragged,
  MIDDLE,
  placeOf,
  ZOOM_MAX,
} from '../model/crop';
import { ACCOUNT_TEXTS } from '@shared/i18n/account';
import { AVATAR_TEXTS } from '../i18n';

export interface NewAvatar {
  file: File;
  crop: CropInput;
}

const BOX = 192;
let editors = 0;

/**
 * Chooses a photo of a person and the square of it (S15.4): by dragging or by the sliders, which
 * work from the keyboard. The page that shows it sends the photo; here nothing is saved.
 */
@Component({
  selector: 'sfl-avatar-editor',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--sfl-gap);
    }
    .side {
      display: flex;
      flex: 1 1 220px;
      flex-direction: column;
      gap: 8px;
      min-width: 0;
    }
    .box {
      position: relative;
      flex: none;
      width: 192px;
      height: 192px;
      overflow: hidden;
      border-radius: var(--sfl-radius);
      background: var(--sfl-surface-2);
      cursor: grab;
      touch-action: none;
    }
    .box img {
      position: absolute;
      max-width: none;
      user-select: none;
      pointer-events: none;
    }
    .error {
      margin: 0;
      color: var(--sfl-neg);
    }
  `,
  template: `
    @if (picked(); as p) {
      <div
        class="box"
        (pointerdown)="grab($event)"
        (pointermove)="drag($event)"
      >
        <img
          [alt]="t().square"
          [src]="p.url"
          [style.width.px]="place().width"
          [style.height.px]="place().height"
          [style.left.px]="place().left"
          [style.top.px]="place().top"
          (load)="measure($any($event.target))"
          (error)="broken()"
        />
      </div>
    } @else {
      <sfl-avatar
        [text]="text()"
        [src]="current()"
        [size]="96"
      />
    }
    <div class="side">
      <div class="k-field">
        <label [for]="id">{{ label() || t().photo }}</label>
        <input
          class="k-input"
          type="file"
          [id]="id"
          [accept]="accept"
          [disabled]="busy()"
          (change)="pick($any($event.target))"
        />
        <span class="k-hint">
          {{ t().hint(maxMb) }}
        </span>
      </div>
      @if (error()) {
        <p
          class="error k-small"
          role="alert"
        >
          {{ error() }}
        </p>
      }
      @if (picked(); as p) {
        @for (s of sliders; track s.key) {
          <div class="k-field">
            <label [for]="id + s.key">{{ t()[s.key] }}</label>
            <input
              type="range"
              step="0.01"
              [id]="id + s.key"
              [min]="s.min"
              [max]="s.max"
              [value]="choice()[s.key]"
              (input)="set(s.key, $any($event.target).value)"
            />
          </div>
        }
        <div class="k-row">
          <button
            sflBtn
            type="button"
            [disabled]="busy() || !size()"
            (click)="save(p.file)"
          >
            {{ busy() ? t().saving : t().save }}
          </button>
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="busy()"
            (click)="reset()"
          >
            {{ words().cancel }}
          </button>
        </div>
      } @else {
        <div class="k-row">
          @if (removable()) {
            <button
              sflBtn
              variant="ghost"
              type="button"
              [disabled]="busy()"
              (click)="removed.emit()"
            >
              {{ t().remove }}
            </button>
          }
          <ng-content />
        </div>
      }
    </div>
  `,
})
export class AvatarEditorComponent {
  /** Empty: "Photo" in the language of the page. */
  readonly label = input('');
  /** The initials while there is no photo. */
  readonly text = input('');
  readonly current = input<string | null>(null);
  readonly removable = input(false);
  readonly busy = input(false);
  readonly saved = output<NewAvatar>();
  readonly removed = output();

  protected readonly t = AVATAR_TEXTS;
  protected readonly words = ACCOUNT_TEXTS;
  protected readonly id = `avatar-editor-${++editors}`;
  protected readonly accept = MEDIA_MIME_TYPES.join(',');
  protected readonly maxMb = MEDIA_MAX_BYTES / 1024 / 1024;
  protected readonly sliders = [
    { key: 'zoom', min: 1, max: ZOOM_MAX },
    { key: 'x', min: 0, max: 1 },
    { key: 'y', min: 0, max: 1 },
  ] as const;

  protected readonly picked = signal<{ file: File; url: string } | null>(null);
  protected readonly error = signal('');
  protected readonly choice = signal<CropChoice>(MIDDLE);
  protected readonly size = signal<{ width: number; height: number } | null>(
    null,
  );
  protected readonly place = computed(() => {
    const { width, height } = this.size() ?? { width: BOX, height: BOX };
    return placeOf(this.choice(), width, height, BOX);
  });
  private last = { x: 0, y: 0 };

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reset());
  }

  protected pick(box: HTMLInputElement) {
    const file = box.files?.[0];
    box.value = '';
    if (!file) return;
    this.reset();
    if (file.size > MEDIA_MAX_BYTES) {
      return this.error.set(this.t().tooBig(this.maxMb));
    }
    this.picked.set({ file, url: URL.createObjectURL(file) });
  }

  protected measure(img: HTMLImageElement) {
    this.size.set({ width: img.naturalWidth, height: img.naturalHeight });
  }

  protected broken() {
    this.reset();
    this.error.set(this.t().broken);
  }

  protected set(key: keyof CropChoice, value: string) {
    this.choice.update(choice => ({ ...choice, [key]: Number(value) }));
  }

  protected grab(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.last = { x: event.clientX, y: event.clientY };
  }

  protected drag(event: PointerEvent) {
    const size = this.size();
    if (!event.buttons || !size) return;
    const [dx, dy] = [event.clientX - this.last.x, event.clientY - this.last.y];
    this.last = { x: event.clientX, y: event.clientY };
    this.choice.update(choice =>
      dragged(choice, size.width, size.height, BOX, dx, dy),
    );
  }

  protected save(file: File) {
    const size = this.size();
    if (!size) return;
    this.saved.emit({
      file,
      crop: cropOf(this.choice(), size.width, size.height),
    });
  }

  /** Back to the photo there was; the page calls it when the new one is saved. */
  reset() {
    const picked = this.picked();
    if (picked) URL.revokeObjectURL(picked.url);
    this.picked.set(null);
    this.size.set(null);
    this.choice.set(MIDDLE);
    this.error.set('');
  }
}
