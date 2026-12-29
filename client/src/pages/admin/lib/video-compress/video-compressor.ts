import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type { FromWorker, ToWorker, Transcode } from './messages';

/**
 * Compresses a video beside the page, in a thread of its own (S15.25). Unsubscribing stops it.
 * A worker for every video: its memory goes back with it.
 */
@Injectable({ providedIn: 'root' })
export class VideoCompressor {
  run(file: Blob, transcode: Transcode = 'auto'): Observable<FromWorker> {
    return new Observable(to => {
      if (!('VideoEncoder' in globalThis)) {
        to.next({ problem: 'absent' });
        to.complete();
        return;
      }
      const worker = new Worker(new URL('./compress.worker', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        to.next(data);
        if (!('share' in data)) to.complete();
      };
      // Also a worker that did not load
      worker.onerror = () => {
        to.next({ problem: 'broken' });
        to.complete();
      };
      worker.postMessage({ file, transcode } satisfies ToWorker);
      return () => worker.terminate();
    });
  }
}
