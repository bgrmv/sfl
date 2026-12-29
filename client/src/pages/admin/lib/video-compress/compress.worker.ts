import { compress, CompressError } from './compress';
import type { FromWorker, ToWorker } from './messages';

const post = (message: FromWorker) => postMessage(message);

addEventListener(
  'message',
  ({ data: { file, force } }: MessageEvent<ToWorker>) => {
    compress(file, share => post({ share }), force).then(
      done => post({ done }),
      (error: unknown) => {
        if (error instanceof CompressError) {
          post({ problem: error.problem });
        } else {
          console.error(error);
          post({ problem: 'broken' });
        }
      },
    );
  },
);
