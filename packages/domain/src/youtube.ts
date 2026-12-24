const ADDRESS =
  /^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|(?:shorts|live|embed)\/)|youtu\.be\/)([\w-]{11})(?![\w-])/;

/** The id of the video by any of its addresses, or `null` when it is not a YouTube video (S15.6). */
export const youtubeId = (address: string): string | null =>
  ADDRESS.exec(address.trim())?.[1] ?? null;
