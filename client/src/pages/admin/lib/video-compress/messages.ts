export interface Compressed {
  /** `null`: the file is light already and goes as it is. */
  video: Blob | null;
  /** The picture of the video. */
  cover: Blob;
  /** The moving preview; `null` in a browser that cannot write WebP. */
  motion: Blob | null;
  about: {
    codec: string | null;
    hdr: boolean;
    from: string;
    to: string;
    seconds: number;
    /** `lost`: the browser cannot read the sound, the video would come out silent. */
    sound: 'kept' | 'none' | 'lost';
    takenAt: string | null;
  };
}

/** Why this browser cannot do it: the page has words for each. */
export type CompressProblem =
  | 'unreadable'
  | 'codec'
  | 'encoder'
  /** The browser has no WebCodecs. */
  | 'absent'
  | 'broken';
/** `auto`: a light one goes as it is; `never`: only its pictures are wanted. */
export type Transcode = 'auto' | 'always' | 'never';
export interface ToWorker {
  file: Blob;
  transcode: Transcode;
}
export type FromWorker =
  { share: number } | { done: Compressed } | { problem: CompressProblem };
