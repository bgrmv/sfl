import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AVATAR_SIZES, MEDIA_MAX_BYTES, type CropInput } from '@sfl/schemas';
import { createReadStream } from 'node:fs';
import { access } from 'node:fs/promises';
import mongoose, { Model } from 'mongoose';

import { ImagesService } from 'src/shared/images/images.service';
import { MediaService } from '../media/media.service';
import { Player } from '../players/players.schema';
import { type IUser, User } from '../users/users.schema';
import { refusal } from 'src/shared/utils/refusal';

/**
 * Photos of people (S15.4). Two places, two owners: `player.photo` is set by who keeps players,
 * `user.avatar` by the person. The own one is shown first; without it the admin's comes back.
 */
@Injectable()
export class AvatarsService {
  constructor(
    @InjectModel(Player.name) private readonly players: Model<Player>,
    @InjectModel(User.name) private readonly users: Model<IUser>,
    private readonly images: ImagesService,
    private readonly media: MediaService,
  ) {}

  async setPhoto(
    playerId: string,
    from: { content?: Buffer; mediaId?: string },
    crop?: CropInput,
  ) {
    if (!(await this.players.exists({ _id: playerId }))) {
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }
    const content = from.mediaId
      ? await this.media.largest(from.mediaId)
      : required(from.content);
    const photo = await this.images.storeAvatar(content, crop);
    await this.replacePhoto(playerId, photo);
    return { photo };
  }

  async removePhoto(playerId: string) {
    await this.replacePhoto(playerId, null);
    return { photo: null };
  }

  private async replacePhoto(playerId: string, photo: string | null) {
    const before = await this.players
      .findByIdAndUpdate(
        playerId,
        photo ? { $set: { photo } } : { $unset: { photo: '' } },
      )
      .exec();
    if (!before) {
      await this.images.removeAvatar(photo);
      throw new NotFoundException(refusal('PLAYER_NOT_FOUND'));
    }
    await this.images.removeAvatar(before.photo);
  }

  async setOwn(userId: string, content: Buffer | undefined, crop?: CropInput) {
    const avatar = await this.images.storeAvatar(required(content), crop);
    return this.replaceOwn(userId, avatar);
  }

  removeOwn(userId: string) {
    return this.replaceOwn(userId, null);
  }

  /** The picture of the Google account becomes the own photo: a copy, so Google sees no visitor. */
  async takeGoogle(userId: string) {
    const user = await this.users
      .findById(new mongoose.Types.UUID(userId))
      .select('identities')
      .lean<{ identities?: { provider: string; picture?: string }[] }>()
      .exec();
    const picture = user?.identities?.find(
      i => i.provider === 'google',
    )?.picture;
    if (!picture) {
      throw new BadRequestException(refusal('GOOGLE_NO_PHOTO'));
    }
    return this.setOwn(userId, await googlePicture(picture));
  }

  private async replaceOwn(userId: string, avatar: string | null) {
    const before = await this.users
      .findByIdAndUpdate(new mongoose.Types.UUID(userId), {
        $set: { avatar: avatar ?? '' },
      })
      .exec();
    if (!before) {
      await this.images.removeAvatar(avatar);
      throw new NotFoundException(refusal('USER_NOT_FOUND'));
    }
    await this.images.removeAvatar(before.avatar);
    return { avatar };
  }

  async open(key: string, size: number) {
    if (
      !/^[0-9a-f-]{36}$/.test(key) ||
      !(AVATAR_SIZES as readonly number[]).includes(size)
    ) {
      throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    }
    const path = this.images.avatarPath(key, size);
    await access(path).catch(() => {
      throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    });
    return createReadStream(path);
  }
}

function required(content: Buffer | undefined): Buffer {
  if (!content?.length) {
    throw new BadRequestException(refusal('PHOTO_REQUIRED'));
  }
  return content;
}

/** Only from the servers of Google, whatever the record says: the address is asked by our server. */
async function googlePicture(address: string): Promise<Buffer> {
  const url = URL.canParse(address) ? new URL(address) : null;
  if (
    url?.protocol !== 'https:' ||
    !url.hostname.endsWith('.googleusercontent.com')
  ) {
    throw new BadRequestException(refusal('GOOGLE_NO_PHOTO'));
  }
  // `=s96-c` at the end is the size
  url.pathname = url.pathname.replace(/=s\d+(-c)?$/, '=s512-c');
  let answer: Response;
  try {
    answer = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
  } catch {
    throw new ServiceUnavailableException(refusal('GOOGLE_SILENT'));
  }
  if (
    !answer.ok ||
    Number(answer.headers.get('content-length') ?? 0) > MEDIA_MAX_BYTES
  ) {
    throw new BadRequestException(refusal('GOOGLE_PHOTO_BROKEN'));
  }
  return Buffer.from(await answer.arrayBuffer());
}
