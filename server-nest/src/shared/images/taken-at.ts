import sharp from 'sharp';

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

export async function takenAtOf(content: Buffer): Promise<Date | null> {
  try {
    return earliestExifDate((await sharp(content).metadata()).exif);
  } catch {
    // A damaged file gets its answer where the pixels are read
    return null;
  }
}
