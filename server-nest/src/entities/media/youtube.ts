import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

/**
 * The picture of a video, taken by the server: a visitor's browser asks YouTube for nothing until
 * the player is opened (S15.6). The host is fixed and the id is checked, so the address cannot be
 * turned to another place.
 */
export async function youtubePicture(videoId: string): Promise<Buffer> {
  for (const name of ['maxresdefault', 'hqdefault']) {
    let answer: Response;
    try {
      answer = await fetch(`https://i.ytimg.com/vi/${videoId}/${name}.jpg`, {
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
    } catch {
      throw new ServiceUnavailableException(
        'YouTube does not answer, try again later',
      );
    }
    if (answer.ok) return Buffer.from(await answer.arrayBuffer());
  }
  throw new BadRequestException('The video is not found on YouTube');
}
