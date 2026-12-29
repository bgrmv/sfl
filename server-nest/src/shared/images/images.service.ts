import { BadRequestException, Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AVATAR_SIZES,
  type CropInput,
  MEDIA_SIZES,
  MOTION_MAX_BYTES,
} from '@sfl/schemas';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

import { detectImageType } from './image-type';
import { checkMotion, MAX_SIDE } from './motion';
import { takenAtOf } from './taken-at';
import { isPlainWebp } from './webp';
import { refusal } from 'src/shared/utils/refusal';

/** A photo of 48 MP passes, a "bomb" of a small file and a huge picture does not. */
const MAX_PIXELS = 50_000_000;
const LARGEST = MEDIA_SIZES[MEDIA_SIZES.length - 1];
const QUALITY = 80;
/** A photo compressed at home (S15.23); a heavier one is compressed again. */
const READY_MAX = 2 * 1024 * 1024;
/** All the frames of a moving photo together: 20 seconds of a phone GIF. */
const MOVING_PIXELS = 100_000_000;
const FRAMES_MAX = 300;
const AVATAR = /^avatars\/([0-9a-f-]{36})$/;

const LONG = 'The moving picture is too long: cut it to some seconds';

export interface PhotoCopy {
  /** The step of the ladder the copy was made for: the name of its file. */
  size: number;
  width: number;
  height: number;
}

interface Pixels {
  data: Buffer;
  width: number;
  height: number;
  channels: 1 | 2 | 3 | 4;
}

/**
 * Copies of photos in WebP (S15.2, ADR 0034). One file at a time: the container has 512 MB and one
 * core, and a photo of 48 MP takes some 160 MB while it is read. The copies carry no EXIF, so no
 * place where the photo was taken; the turn of the camera is applied to the pixels.
 */
@Injectable()
export class ImagesService implements OnModuleInit {
  readonly dir: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(config: ConfigService) {
    this.dir = resolve(config.getOrThrow<string>('MEDIA_DIR'));
    sharp.cache(false);
    sharp.concurrency(1);
  }

  async onModuleInit() {
    await mkdir(join(this.dir, 'avatars'), { recursive: true });
  }

  /** Writes the copies `<base>-<size>.webp`; a small photo is never made larger. */
  async storePhoto(content: Buffer, base: string, dir = this.dir) {
    const { copies, takenAt } = await this.alone(async () => {
      const takenAt = await takenAtOf(content);
      const pixels = await this.read(content);
      const long = Math.max(pixels.width, pixels.height);
      const ready =
        content.length <= READY_MAX &&
        detectImageType(content) === 'image/webp' &&
        isPlainWebp(content) &&
        (await sharp(content).metadata()).width === pixels.width;
      const copies: { copy: PhotoCopy; data: Buffer }[] = [];
      for (const size of MEDIA_SIZES) {
        // Compressed once more it would only look worse
        if (ready && size >= long) {
          const { width, height } = pixels;
          copies.push({ copy: { size, width, height }, data: content });
          break;
        }
        const { data, info } = await this.open(pixels)
          .resize(size, size, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: QUALITY })
          .toBuffer({ resolveWithObject: true });
        copies.push({
          copy: { size, width: info.width, height: info.height },
          data,
        });
        if (size >= long) break;
      }
      return { copies, takenAt };
    });
    try {
      for (const { copy, data } of copies) {
        await writeFile(this.copyPath(base, copy.size, dir), data);
      }
    } catch (error) {
      await this.removePhoto(base, dir);
      throw error;
    }
    return {
      variants: copies.map(c => c.copy),
      bytes: copies.reduce((sum, c) => sum + c.data.length, 0),
      takenAt,
    };
  }

  /**
   * The moving picture of a GIF or an animated WebP (S15.23), or `null` for a still one. A good small
   * WebP is taken as it came, the rest becomes one.
   */
  async moving(content: Buffer): Promise<Buffer | null> {
    const type = detectImageType(content);
    if (type !== 'image/gif' && type !== 'image/webp') return null;
    return this.alone(async () => {
      const { pages = 1, width, height } = await sharp(content).metadata();
      if (pages < 2) return null;
      if (type === 'image/webp' && content.length <= MOTION_MAX_BYTES) {
        try {
          checkMotion(content);
          return content;
        } catch {
          // Too large, or with data of a phone: it is made anew
        }
      }
      if (pages > FRAMES_MAX || pages * width * height > MOVING_PIXELS) {
        throw new BadRequestException(LONG);
      }
      for (const [side, quality] of [
        [MAX_SIDE, 60],
        [480, 45],
      ]) {
        const data = await sharp(content, {
          animated: true,
          limitInputPixels: MOVING_PIXELS,
        })
          .resize({
            // The frames stand one under another: only the width can be limited
            width: Math.round(
              width * Math.min(1, side / Math.max(width, height)),
            ),
          })
          .webp({ quality, loop: 0 })
          .toBuffer()
          .catch(() => {
            throw new BadRequestException(refusal('PHOTO_DAMAGED'));
          });
        if (data.length <= MOTION_MAX_BYTES) return data;
      }
      throw new BadRequestException(LONG);
    });
  }

  copyPath(base: string, size: number, dir = this.dir) {
    return join(dir, `${base}-${size}.webp`);
  }

  async removePhoto(base: string, dir = this.dir) {
    await Promise.all(
      MEDIA_SIZES.map(size => this.drop(this.copyPath(base, size, dir))),
    );
  }

  /** The square of a photo in every size of an avatar; the answer is what the record keeps. */
  async storeAvatar(
    content: Buffer,
    crop?: CropInput,
    { key = randomUUID() as string, dir = this.dir } = {},
  ): Promise<string> {
    const files = await this.alone(async () => {
      const pixels = await this.read(content);
      const square = squareOf(pixels.width, pixels.height, crop);
      const list: { size: number; data: Buffer }[] = [];
      for (const size of AVATAR_SIZES) {
        const data = await this.open(pixels)
          .extract(square)
          .resize(size, size)
          .webp({ quality: QUALITY })
          .toBuffer();
        list.push({ size, data });
      }
      return list;
    });
    for (const { size, data } of files) {
      await writeFile(this.avatarPath(key, size, dir), data);
    }
    return `avatars/${key}`;
  }

  avatarPath(key: string, size: number, dir = this.dir) {
    return join(dir, 'avatars', `${key}-${size}.webp`);
  }

  /** Safe for any stored value: an address of another site has no files here. */
  async removeAvatar(value: string | null | undefined) {
    const key = AVATAR.exec(value ?? '')?.[1];
    if (!key) return;
    await Promise.all(
      AVATAR_SIZES.map(size => this.drop(this.avatarPath(key, size))),
    );
  }

  /** How many files the folder holds: for tests and checks. */
  async files() {
    return (await readdir(this.dir, { recursive: true })).filter(name =>
      /\.\w+$/.test(name),
    );
  }

  private async drop(path: string) {
    await unlink(path).catch(() => undefined);
  }

  /** The pixels, turned as the camera was held, at most as large as the largest copy. */
  private async read(content: Buffer): Promise<Pixels> {
    // The bytes decide, not the name: sharp itself also reads SVG, which is a script
    if (!detectImageType(content)) {
      throw new BadRequestException(refusal('PHOTO_FORMAT'));
    }
    try {
      const { data, info } = await sharp(content, {
        limitInputPixels: MAX_PIXELS,
        failOn: 'error',
      })
        .autoOrient()
        .resize(LARGEST, LARGEST, { fit: 'inside', withoutEnlargement: true })
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      return {
        data,
        width: info.width,
        height: info.height,
        channels: info.channels as Pixels['channels'],
      };
    } catch (error) {
      throw new BadRequestException(
        refusal(
          /pixel limit/i.test(String(error))
            ? 'PHOTO_TOO_LARGE'
            : 'PHOTO_DAMAGED',
        ),
      );
    }
  }

  private open({ data, width, height, channels }: Pixels) {
    return sharp(data, { raw: { width, height, channels } });
  }

  /** The next photo waits for the one before it, whether that one worked or not. */
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }
}

/** The square to cut: `crop` in shares of the photo, the middle without it; always inside. */
export function squareOf(width: number, height: number, crop?: CropInput) {
  const short = Math.min(width, height);
  const side = Math.max(1, Math.round(short * (crop?.size ?? 1)));
  const at = (length: number, share: number | undefined) =>
    Math.min(
      length - side,
      Math.max(
        0,
        Math.round(share === undefined ? (length - side) / 2 : share * length),
      ),
    );
  return {
    left: at(width, crop?.x),
    top: at(height, crop?.y),
    width: side,
    height: side,
  };
}
