import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MediaService } from '@entities/media';
import { youtubeId } from '@sfl/domain';
import {
  MEDIA_MAX_BYTES,
  MEDIA_MIME_TYPES,
  type MediaDTO,
  type MediaInput,
} from '@sfl/schemas';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';
import { KIT } from '@shared/ui/kit';
import { firstValueFrom } from 'rxjs';

type State = 'waiting' | 'sending' | 'added' | 'known' | 'failed';
interface Sent {
  file: File;
  state: State;
  reason: string;
}

const WORDS: Record<State, string> = {
  waiting: 'waits',
  sending: 'uploading…',
  added: 'added',
  known: 'already in the album',
  failed: 'not added',
};
const MB = 1024 * 1024;

let uploads = 0;

/**
 * Photos from this computer and a video of YouTube (S15.8, S15.10). The files go one by one: the
 * server reads one at a time, and one bad file does not stop the others.
 */
@Component({
  selector: 'sfl-media-upload',
  imports: [...KIT],
  providers: [MediaService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--sfl-gap);
    }
    .drop {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--sfl-pad-card);
      border: 2px dashed var(--sfl-border);
      border-radius: var(--sfl-radius);
    }
    .drop.over {
      border-color: var(--sfl-accent);
    }
    ul {
      max-height: 240px;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    li {
      overflow-wrap: anywhere;
    }
    .failed {
      color: var(--sfl-neg);
    }
    form {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 8px 12px;
    }
    form .k-field {
      flex: 1 1 240px;
    }
    p {
      margin: 0;
    }
  `,
  template: `
    <div
      class="drop"
      [class.over]="over()"
      (dragover)="$event.preventDefault(); over.set(!disabled())"
      (dragleave)="over.set(false)"
      (drop)="drop($event)"
    >
      <label [for]="id">Photos from this computer, or drop them here</label>
      <input
        class="k-input"
        type="file"
        multiple
        [id]="id"
        [accept]="accept"
        [disabled]="disabled() || busy()"
        (change)="pick($any($event.target))"
      />
      <span class="k-hint">
        JPG, PNG or WebP, up to {{ maxMb }} MB each. The place where a photo was
        taken is removed. Photos can show people: publish only what the league
        agreed to.
      </span>
    </div>
    @if (sent().length) {
      <p
        role="status"
        class="k-small"
      >
        {{ finished() }} of {{ sent().length }} done
      </p>
      <ul class="k-small">
        @for (s of sent(); track $index) {
          <li [class.failed]="s.state === 'failed'">
            {{ s.file.name }}: {{ words[s.state] }}
            @if (s.reason) {
              — {{ s.reason }}
            }
          </li>
        }
      </ul>
      @if (failed().length && !busy()) {
        <div class="k-row">
          <button
            sflBtn
            variant="ghost"
            type="button"
            [disabled]="disabled()"
            (click)="retry()"
          >
            Try the failed ones again
          </button>
        </div>
      }
    }
    <form (submit)="$event.preventDefault(); addVideo()">
      <div class="k-field">
        <label [for]="id + '-video'">Video: a link of YouTube</label>
        <input
          class="k-input"
          type="url"
          autocomplete="off"
          placeholder="https://youtu.be/…"
          [id]="id + '-video'"
          [disabled]="disabled()"
          [value]="link()"
          (input)="link.set($any($event.target).value); videoError.set('')"
        />
      </div>
      <button
        sflBtn
        type="submit"
        [disabled]="disabled() || adding() || !videoReady()"
      >
        {{ adding() ? 'Adding…' : 'Add the video' }}
      </button>
    </form>
    @if (videoError()) {
      <p
        class="k-small failed"
        role="alert"
      >
        {{ videoError() }}
      </p>
    }
  `,
})
export class MediaUploadComponent {
  private readonly media = inject(MediaService);
  /** What every file gets: the game, the season, the players, hidden or not. */
  readonly fields = input<MediaInput>({});
  readonly disabled = input(false);
  /** A photo or a video is in the album; one that was there already comes with `duplicate`. */
  readonly added = output<MediaDTO>();

  protected readonly id = `media-upload-${++uploads}`;
  protected readonly accept = MEDIA_MIME_TYPES.join(',');
  protected readonly maxMb = MEDIA_MAX_BYTES / MB;
  protected readonly words = WORDS;
  protected readonly over = signal(false);
  protected readonly busy = signal(false);
  protected readonly sent = signal<readonly Sent[]>([]);
  protected readonly failed = computed(() =>
    this.sent().filter(s => s.state === 'failed'),
  );
  protected readonly finished = computed(
    () =>
      this.sent().filter(s => s.state !== 'waiting' && s.state !== 'sending')
        .length,
  );

  protected readonly link = signal('');
  protected readonly adding = signal(false);
  protected readonly videoError = signal('');
  protected readonly videoReady = computed(() => !!youtubeId(this.link()));

  protected pick(box: HTMLInputElement) {
    const files = [...(box.files ?? [])];
    // The same file can be chosen again after a failure
    box.value = '';
    void this.send(files);
  }

  protected drop(event: DragEvent) {
    event.preventDefault();
    this.over.set(false);
    if (this.disabled() || this.busy()) return;
    void this.send([...(event.dataTransfer?.files ?? [])]);
  }

  protected retry() {
    void this.send(this.failed().map(s => s.file));
  }

  private async send(files: File[]) {
    if (!files.length || this.busy()) return;
    this.busy.set(true);
    this.sent.set(
      files.map(file => ({ file, state: 'waiting' as const, reason: '' })),
    );
    // The choice of the moment they were sent: a change meanwhile is for the next ones
    const fields = this.fields();
    for (const [i, file] of files.entries()) {
      const reason = refusal(file);
      if (reason) {
        this.mark(i, 'failed', reason);
        continue;
      }
      this.mark(i, 'sending');
      const result = await firstValueFrom(
        this.media.upload(file, fields).pipe(toResult()),
      );
      if (!result.ok) {
        this.mark(i, 'failed', apiErrorMessage(result.error));
        continue;
      }
      this.mark(i, result.value.duplicate ? 'known' : 'added');
      this.added.emit(result.value);
    }
    this.busy.set(false);
  }

  private mark(at: number, state: State, reason = '') {
    this.sent.update(list =>
      list.map((s, i) => (i === at ? { ...s, state, reason } : s)),
    );
  }

  protected addVideo() {
    if (!this.videoReady() || this.adding()) return;
    this.adding.set(true);
    this.videoError.set('');
    this.media
      .addYoutube({ ...this.fields(), url: this.link().trim() })
      .pipe(toResult())
      .subscribe(result => {
        this.adding.set(false);
        if (!result.ok) {
          return this.videoError.set(apiErrorMessage(result.error));
        }
        this.link.set('');
        this.added.emit(result.value);
      });
  }
}

/** What is known without the server. */
function refusal(file: File): string {
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type)) {
    return 'HEIC of an iPhone cannot be read: save it as JPEG';
  }
  if (file.size > MEDIA_MAX_BYTES) return `over ${MEDIA_MAX_BYTES / MB} MB`;
  return '';
}
