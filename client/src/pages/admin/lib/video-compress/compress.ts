import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  type InputVideoTrack,
  Output,
  WebMOutputFormat,
} from 'mediabunny';
import { animatedWebp } from './animated-webp';
import type { Compressed, CompressProblem, Transcode } from './messages';
import { fit, isLight, previewPlan, type Size, videoPlan } from './plan';

export class CompressError extends Error {
  constructor(readonly problem: CompressProblem) {
    super(problem);
  }
}

/**
 * A video of a phone as the site takes it (S15.25): WebM of VP9 and Opus up to 1280 px, its picture
 * and its moving preview. Runs in a worker. The place of the shot and the phone are not carried over,
 * only the moment.
 */
export async function compress(
  file: Blob,
  progress: (share: number) => void = () => undefined,
  mode: Transcode = 'auto',
): Promise<Compressed> {
  using input = new Input({
    source: new BlobSource(file),
    formats: ALL_FORMATS,
  });
  const track = await input.getPrimaryVideoTrack().catch(() => null);
  if (!track) throw new CompressError('unreadable');
  const codec = await track.getCodec();
  if (!(await track.canDecode())) throw new CompressError('codec');
  const source = {
    width: await track.getDisplayWidth(),
    height: await track.getDisplayHeight(),
    fps: (await track.computePacketStats(200)).averagePacketRate,
  };
  const seconds = await input.computeDuration();
  const { creationTime } = await input.getMetadataTags();
  const asItIs =
    mode === 'never' ||
    (mode === 'auto' &&
      isLight({
        ...source,
        codec,
        mime: await input.getMimeType(),
        bitrate: (file.size * 8) / seconds,
      }));
  const made = asItIs
    ? null
    : await transcode(input, source, creationTime ?? null, progress);

  const { cover, motion } = await pictures(track, source, seconds);
  return {
    video: made?.video ?? null,
    cover,
    motion,
    about: {
      codec,
      hdr: await track.hasHighDynamicRange(),
      from: `${source.width}x${source.height}, ${Math.round(source.fps)} fps`,
      to: made?.size ?? 'as it is',
      seconds,
      sound: !(await input.getPrimaryAudioTrack())
        ? 'none'
        : !made || made.sound
          ? 'kept'
          : 'lost',
      takenAt: creationTime?.toISOString() ?? null,
    },
  };
}

/** Only the main picture and sound: a phone writes more tracks, with the place among them. */
async function transcode(
  input: Input,
  source: Size & { fps: number },
  takenAt: Date | null,
  progress: (share: number) => void,
) {
  const plan = videoPlan(source);

  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  const conversion = await Conversion.init({
    input,
    output,
    tracks: 'primary',
    video: {
      width: plan.width,
      height: plan.height,
      fit: 'fill',
      frameRate: plan.frameRate,
      codec: 'vp9',
      bitrate: plan.bitrate,
      allowTransformationMetadata: false,
      forceTranscode: true,
    },
    audio: { codec: 'opus', bitrate: 96_000, numberOfChannels: 2 },
    // `null`: the moment of the shot is not known, and the moment of compressing says nothing
    tags: { creationTime: takenAt },
    showWarnings: false,
  });
  const lost = conversion.discardedTracks.some(d => d.track.type === 'video');
  if (!conversion.isValid || lost) throw new CompressError('encoder');
  conversion.onProgress = share => progress(share);
  await conversion.execute();

  return {
    video: new Blob([target.buffer!], { type: 'video/webm' }),
    size: `${plan.width}x${plan.height}`,
    sound: conversion.utilizedTracks.some(t => t.type === 'audio'),
  };
}

async function pictures(track: InputVideoTrack, source: Size, seconds: number) {
  const preview = previewPlan(source, seconds);
  const large = new CanvasSink(track, { ...fit(source, 1280), fit: 'fill' });
  const start = await track.getFirstTimestamp();
  const still = await large.getCanvas(start + preview.cover);
  if (!still) throw new CompressError('unreadable');
  const cover = await toBlob(still.canvas, 'image/jpeg', 0.85);

  const { width, height, ms, times } = preview;
  const small = new CanvasSink(track, {
    width,
    height,
    fit: 'fill',
    poolSize: 1,
  });
  const frames: Uint8Array[] = [];
  for await (const frame of small.canvasesAtTimestamps(
    times.map(t => start + t),
  )) {
    if (!frame) continue;
    const blob = await toBlob(frame.canvas, 'image/webp', 0.55);
    // Safari answers with a PNG
    if (blob.type !== 'image/webp') return { cover, motion: null };
    frames.push(new Uint8Array(await blob.arrayBuffer()));
  }
  const motion =
    frames.length > 1
      ? new Blob([animatedWebp(frames, { width, height, ms })], {
          type: 'image/webp',
        })
      : null;
  return { cover, motion };
}

/** In a worker every canvas is an `OffscreenCanvas`. */
const toBlob = (
  canvas: HTMLCanvasElement | OffscreenCanvas,
  type: string,
  quality: number,
) => (canvas as OffscreenCanvas).convertToBlob({ type, quality });
