/** The long side of a video on the site, in pixels: what the script makes (S15.20). */
export const VIDEO_MAX_SIDE = 1280;
/** The headers of ten minutes take well under 1 MB; more is not a video for the site. */
export const HEADERS_MAX = 8 * 1024 * 1024;
/** The parts of a file on its top level: ten minutes have hundreds, never this many. */
export const PARTS_MAX = 20_000;
/** The place of the shot as iPhone, Android, 3GPP and Matroska write it. */
export const PLACE = /\xa9xyz|loci|location|latitude|longitude|gps/i;

export interface VideoFacts {
  /** Whole seconds, at least one. */
  duration: number;
  /** As it is shown, after the turn. */
  width: number;
  height: number;
  /** When it was recorded; the script keeps it, `null` when the file does not tell. */
  takenAt: Date | null;
}

/** Why a file cannot be on the site; the text is for the person who uploads it. */
export class VideoRefused extends Error {}

export const refuse = (reason: string): never => {
  throw new VideoRefused(`${reason}: compress it with sfl-video.cmd`);
};

/** The common end of both readers: what is allowed on the site. */
export function factsFrom(
  seconds: number,
  { width, height }: { width: number; height: number },
  takenAt: Date | null,
): VideoFacts {
  if (!width || !height || !(seconds > 0)) refuse('The file is damaged');
  if (Math.max(width, height) > VIDEO_MAX_SIDE) {
    refuse(`It is over ${VIDEO_MAX_SIDE} px`);
  }
  return {
    duration: Math.max(1, Math.round(seconds)),
    width,
    height,
    // A phone with no clock set writes its first day
    takenAt:
      takenAt && takenAt.getTime() > Date.UTC(1990, 0) && takenAt <= new Date()
        ? takenAt
        : null,
  };
}
