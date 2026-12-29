/** The long side of a video and of its moving preview on the site: the server takes no more. */
const VIDEO_SIDE = 1280;
const PREVIEW_SIDE = 480;
const FPS = 30;
/** Bits a second for 1280x720 with 30 frames; a smaller picture gets its share. */
const BITRATE = 2_000_000;

/** Heavier than this is worth compressing: the script of the league stays under it. */
const LIGHT = 4_000_000;

const CLIPS = 5;
const PREVIEW_FPS = 10;

export interface Size {
  width: number;
  height: number;
}

/** Not larger than the limit nor than it was; an encoder takes only even sides. */
export function fit({ width, height }: Size, side: number): Size {
  const scale = Math.min(1, side / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(width), height: even(height) };
}

export function videoPlan(source: Size & { fps: number }) {
  const size = fit(source, VIDEO_SIDE);
  const share = (size.width * size.height) / (1280 * 720);
  return {
    ...size,
    // Two frames of rounding: 30.02 of a phone is still 30
    frameRate: source.fps > FPS + 2 ? FPS : undefined,
    bitrate: Math.round(BITRATE * Math.min(1, Math.max(0.25, share))),
  };
}

/** A video that the site takes as it is: compressing it again would only spoil it. */
export const isLight = (
  video: Size & { mime: string; codec: string | null; bitrate: number },
) =>
  /^video\/(mp4|webm)/.test(video.mime) &&
  ['avc', 'vp8', 'vp9'].includes(video.codec ?? '') &&
  Math.max(video.width, video.height) <= VIDEO_SIDE &&
  video.bitrate <= LIGHT;

/**
 * The moments of the preview: a second from the middle of every fifth of the video, because at both
 * ends the phone often looks at the ground; a short one goes whole.
 */
export function previewPlan(source: Size, seconds: number) {
  const step = 1 / PREVIEW_FPS;
  const length = Math.min(CLIPS, seconds);
  const clips = seconds > CLIPS ? CLIPS : 1;
  const clip = length / clips;
  const frames = Math.max(2, Math.floor(clip / step + 1e-6));
  const times = Array.from({ length: clips }, (_, c) => {
    const start = (seconds / clips) * (c + 0.5) - clip / 2;
    return Array.from({ length: frames }, (_, f) => start + f * step);
  }).flat();
  return {
    ...fit(source, PREVIEW_SIDE),
    ms: 1000 / PREVIEW_FPS,
    times: times.map(t => Math.min(t, Math.max(0, seconds - step))),
    /** The picture of the video: the beginning is often the ground under the feet. */
    cover: seconds / 2,
  };
}
