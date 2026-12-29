import sharp from 'sharp';

/** A clock east of UTC is ahead of it. */
const DAY = 86_400_000;

/**
 * When the photo was taken, by the EXIF of the camera. The dates of EXIF are plain text with no
 * time zone; the earliest is the shot, the later ones are edits. Read as UTC: the day matters here.
 */
export function earliestExifDate(exif: Buffer | undefined): Date | null {
  const dates = [
    ...(exif?.toString('latin1') ?? '').matchAll(
      /(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/g,
    ),
  ]
    .map(([, y, m, d, time]) => new Date(`${y}-${m}-${d}T${time}Z`))
    // A camera with no clock set writes 0000 or its first year
    .filter(date => date.getTime() > Date.UTC(1990, 0) && date <= new Date());
  return dates.sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

/** The script calls a file by the clock of the shot: `photo-2026-12-27_20-14-15.webp` (S15.23). */
export function dateInName(name = ''): Date | null {
  const [, day, h, m, s] =
    /(\d{4}-\d\d-\d\d)_(\d\d)-(\d\d)-(\d\d)/.exec(name) ?? [];
  const date = new Date(`${day}T${h}:${m}:${s}Z`);
  return date.getTime() > Date.UTC(1990, 0) &&
    date.getTime() <= Date.now() + DAY
    ? date
    : null;
}

const RIGA = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Riga',
  dateStyle: 'short',
  timeStyle: 'medium',
});

/** A moment as the clock of the league showed it, the way EXIF keeps it: photos and videos of one game stand in one order. */
export const clockOf = (moment: Date) =>
  new Date(`${RIGA.format(moment).replace(' ', 'T')}Z`);

export async function takenAtOf(content: Buffer): Promise<Date | null> {
  try {
    return earliestExifDate((await sharp(content).metadata()).exif);
  } catch {
    // A damaged file gets its answer where the pixels are read
    return null;
  }
}
