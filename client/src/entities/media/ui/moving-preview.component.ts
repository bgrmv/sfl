import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import type { MediaDTO } from '@sfl/schemas';
import { motionUrl } from '../lib/media-url';
import { MotionTurn } from '../model/motion-turn';

/** Over five seconds a page needs a button of pause (WCAG 2.2.2); the scripts cut four or five. */
const PLAYS = 5000;

/**
 * Some seconds of a video, or a GIF (S15.23), over its still picture (S15.22). It plays once when it comes into view and
 * again under the mouse, never for who asked for less motion or saves traffic: then nothing is
 * loaded. Put it into a box with `position: relative`, over the `<img>`.
 */
@Component({
  selector: 'sfl-moving-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '(mouseenter)': 'ask()' },
  styles: `
    :host {
      position: absolute;
      inset: 0;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: 50% 35%;
      opacity: 0;
      transition: opacity 0.25s;
    }
    img.on {
      opacity: 1;
    }
  `,
  template: `
    @if (playing()) {
      <img
        alt=""
        decoding="async"
        [class.on]="loaded()"
        [src]="url()"
        (load)="start()"
        (error)="stop()"
      />
    }
  `,
})
export class MovingPreviewComponent {
  readonly media = input.required<MediaDTO>();

  private readonly turn = inject(MotionTurn);
  private readonly calm = calm();
  private timer?: ReturnType<typeof setTimeout>;
  protected readonly loaded = signal(false);
  protected readonly url = computed(() => motionUrl(this.media()));
  protected readonly playing = computed(() => this.turn.current() === this);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let observer: IntersectionObserver | undefined;
    afterNextRender(() => {
      if (this.calm || typeof IntersectionObserver === 'undefined') return;
      observer = new IntersectionObserver(
        ([entry]) => (entry.isIntersecting ? this.ask() : this.stop()),
        { threshold: 0.6 },
      );
      observer.observe(host);
    });
    // Another video in the same box begins from its own start
    effect(() => {
      this.url();
      this.loaded.set(false);
    });
    inject(DestroyRef).onDestroy(() => {
      observer?.disconnect();
      this.stop();
    });
  }

  protected ask() {
    if (!this.calm) this.turn.join(this);
  }

  protected start() {
    this.loaded.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.stop(), PLAYS);
  }

  protected stop() {
    clearTimeout(this.timer);
    this.loaded.set(false);
    this.turn.leave(this);
  }
}

function calm(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean };
  };
  return (
    !!connection?.saveData ||
    // i18n-same: a question to the browser, nobody reads it
    !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}
