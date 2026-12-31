import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  OnModuleInit,
  PayloadTooLargeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { FIRST_SEASON, seasonOf, youtubeId } from '@sfl/domain';
import type {
  GameCover,
  MediaAlbums,
  MediaBulkInput,
  MediaDTO,
  MediaFolders,
  MediaInput,
  MediaOrderInput,
  MediaPatch,
  MediaSummary,
  YoutubeInput,
} from '@sfl/schemas';
import {
  GIF_MAX_BYTES,
  MEDIA_ALBUM_ROW,
  MEDIA_MAX_BYTES,
  MEDIA_PAGE_MAX,
  MOTION_MAX_BYTES,
} from '@sfl/schemas';
import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Model, Types } from 'mongoose';
import sharp from 'sharp';

import { detectImageType, EXTENSIONS } from 'src/shared/images/image-type';
import { checkMotion } from 'src/shared/images/motion';
import { ImagesService } from 'src/shared/images/images.service';
import { clockOf, dateInName } from 'src/shared/images/taken-at';
import {
  readVideo,
  VIDEO_TYPES,
  type VideoFormat,
  VideoRefused,
} from 'src/shared/video/video';
import { EnumGameStatus, Game } from '../games/game.schema';
import { withGameNumbers } from './game-numbers';
import { incomingDir } from './incoming';
import {
  ALBUM_GAME,
  type AlbumRow,
  ALBUMS,
  albumsOf,
  sortAlbums,
} from './media-albums';
import type { MediaAlbumsQuery, MediaFilters, MediaQuery } from './media.query';
import { Media } from './media.schema';
import { youtubePicture } from './youtube';
import { refusal } from 'src/shared/utils/refusal';

export const MEDIA_PAGE_DEFAULT = 60;
const HOUR = 3_600_000;
/** In the album of a game the numbered ones go first, the rest after them by time (S15.24). */
const IN_PLACE = {
  $addFields: { turn: { $ifNull: ['$place', Number.MAX_SAFE_INTEGER] } },
};
/** What this service writes; anything else in the folder is not ours to touch. */
const OURS = /^[0-9a-f-]{36}(-\d+|-motion)?\.(webp|jpg|png|gif|mp4|webm)$/;

type StoredMedia = Media & { _id: Types.ObjectId };
type Origin = Pick<Media, 'kind' | 'source' | 'videoId'>;

/** A file received to the disk. */
type Received =
  { path: string; size: number; originalname?: string } | undefined;

const motionOf = (file: string) => `${baseOf(file)}-motion.webp`;
const oid = (value: string) => new Types.ObjectId(value);
const baseOf = (file: string) => file.replace(/\.\w+$/, '');
const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );
const isDuplicate = (error: unknown) =>
  (error as { code?: number })?.code === 11000;

@Injectable()
export class MediaService implements OnModuleInit {
  private readonly secret: string;
  /** The most the files may take together, in bytes (S15.12). */
  private readonly limit: number;

  constructor(
    @InjectModel(Media.name) private readonly model: Model<Media>,
    @InjectModel(Game.name) private readonly games: Model<Game>,
    private readonly images: ImagesService,
    config: ConfigService,
  ) {
    this.secret = config.getOrThrow<string>('ACCESS_TOKEN_SECRET');
    this.limit = config.getOrThrow<number>('MEDIA_LIMIT_GB') * 1024 ** 3;
  }

  /** What a stopped server left half received belongs to nobody. */
  async onModuleInit() {
    const dir = incomingDir(this.images.dir);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
  }

  async upload(content: Buffer | undefined, input: MediaInput, name?: string) {
    if (!content?.length) {
      throw new BadRequestException(refusal('PHOTO_REQUIRED'));
    }
    if (
      detectImageType(content) === 'image/gif' &&
      content.length > GIF_MAX_BYTES
    ) {
      throw new PayloadTooLargeException('The GIF is over 10 MB');
    }
    const hash = createHash('sha256').update(content).digest('hex');
    return this.add(
      content,
      hash,
      { kind: 'photo', source: 'upload' },
      input,
      dateInName(name),
    );
  }

  /**
   * A video compressed at home, with its picture (S15.20) and its moving preview (S15.22). They wait
   * on the disk, the video is moved
   * and never read whole: the container has 512 MB. The caller erases what is left of them.
   */
  async addVideo(
    {
      video: file,
      picture,
      motion,
    }: { video: Received; picture?: Received; motion?: Received },
    input: MediaInput,
  ) {
    if (!file?.size) throw new BadRequestException('There is no video');
    if (picture && picture.size > MEDIA_MAX_BYTES) {
      throw new PayloadTooLargeException('The picture of the video is too big');
    }
    if (motion && motion.size > MOTION_MAX_BYTES) {
      throw new PayloadTooLargeException('The moving preview is over 2 MB');
    }
    const facts = await this.factsOf(file);
    const moving = motion && (await readFile(motion.path));
    if (moving) checkMotion(moving);
    const sha = createHash('sha256');
    await pipeline(createReadStream(file.path), sha);
    const hash = sha.digest('hex');
    const known = await this.known(hash);
    if (known) return known;
    const links = await this.links(input);
    const size = file.size + (moving?.length ?? 0);
    await this.needPlace(size);

    const base = randomUUID();
    const { variants, bytes } = await this.images.storePhoto(
      picture
        ? await readFile(picture.path)
        : // The first frame of the moving preview is better than no picture
          moving
          ? await sharp(moving).png().toBuffer()
          : await plainPicture(facts),
      base,
    );
    const taken = facts.takenAt
      ? clockOf(facts.takenAt)
      : dateInName(file.originalname);
    const path = join(this.images.dir, `${base}.${facts.format}`);
    try {
      await rename(file.path, path);
      if (moving) await writeFile(this.motionPath(path), moving);
      const created = await this.model.create({
        kind: 'video',
        source: 'upload',
        ...links,
        season: links.season ?? (input.gameId ? null : seasonByDate(taken)),
        takenAt: taken,
        at: taken ?? new Date(),
        file: `${base}.${facts.format}`,
        hash,
        variants,
        bytes: bytes + size,
        duration: facts.duration,
        ...(moving ? { motion: true } : {}),
      });
      return await this.forStaff(created);
    } catch (error) {
      return this.undo(error, base, path, hash);
    }
  }

  /** The moving preview of a video that came without one (S15.28). */
  async addMotion(id: string, moving: Buffer | undefined) {
    if (!moving?.length) throw new BadRequestException('There is no preview');
    checkMotion(moving);
    const media = await this.model.findById(id).lean<StoredMedia>().exec();
    if (!media || !isVideoFile(media)) {
      throw new NotFoundException('The video is not found');
    }
    // Browsers keep the file for good: another one at the same address would not be seen
    const there = () =>
      new ConflictException('The video has a moving preview already');
    if (media.motion) throw there();
    await this.needPlace(moving.length);
    // Aside first: of two at once only the one that is written down gets to the album
    const mine = join(incomingDir(this.images.dir), randomUUID());
    await writeFile(mine, moving);
    try {
      const changed = await this.model
        .findOneAndUpdate(
          { _id: media._id, motion: { $ne: true } },
          { $set: { motion: true }, $inc: { bytes: moving.length } },
          { returnDocument: 'after' },
        )
        .exec();
      if (!changed) throw there();
      await rename(mine, this.motionPath(media.file));
      return await this.forStaff(changed);
    } finally {
      await unlink(mine).catch(() => undefined);
    }
  }

  private async factsOf({ path, size }: { path: string; size: number }) {
    const file = await open(path);
    try {
      return await readVideo(file, size);
    } catch (error) {
      if (error instanceof VideoRefused) {
        throw new BadRequestException(error.message);
      }
      throw error;
    } finally {
      await file.close();
    }
  }

  /** A video stays at YouTube; its picture is kept here (S15.6). */
  async addYoutube({ url, ...input }: YoutubeInput) {
    const videoId = youtubeId(url);
    if (!videoId) {
      throw new BadRequestException(
        'It is not an address of a YouTube video, like https://youtu.be/…',
      );
    }
    const hash = `youtube:${videoId}`;
    const known = await this.known(hash);
    if (known) return known;
    return this.add(
      await youtubePicture(videoId),
      hash,
      { kind: 'video', source: 'youtube', videoId },
      input,
    );
  }

  private async known(hash: string) {
    const media = await this.model.findOne({ hash }).exec();
    return media ? { ...(await this.forStaff(media)), duplicate: true } : null;
  }

  private async add(
    content: Buffer,
    hash: string,
    origin: Origin,
    input: MediaInput,
    named: Date | null = null,
  ) {
    const known = await this.known(hash);
    if (known) return known;
    const links = await this.links(input);
    await this.needPlace(content.length);

    const base = randomUUID();
    const { variants, bytes, takenAt } = await this.images.storePhoto(
      content,
      base,
    );
    // The copies are made, so the type is one of the known
    const file = `${base}.${EXTENSIONS[detectImageType(content)!]}`;
    const path = join(this.images.dir, file);
    // The day the picture of a video was made says nothing about the video
    const taken = origin.kind === 'photo' ? (takenAt ?? named) : null;
    try {
      const moving =
        origin.kind === 'photo' ? await this.images.moving(content) : null;
      if (moving) await writeFile(this.motionPath(path), moving);
      await writeFile(path, content, { flag: 'wx' });
      const created = await this.model.create({
        ...origin,
        ...links,
        season: links.season ?? (input.gameId ? null : seasonByDate(taken)),
        file,
        hash,
        variants,
        bytes: bytes + content.length + (moving?.length ?? 0),
        ...(moving ? { motion: true } : {}),
        takenAt: taken,
        at: taken ?? new Date(),
      });
      return await this.forStaff(created);
    } catch (error) {
      return this.undo(error, base, path, hash);
    }
  }

  private motionPath(file: string) {
    return join(this.images.dir, motionOf(basename(file)));
  }

  private async undo(error: unknown, base: string, path: string, hash: string) {
    await unlink(path).catch(() => undefined);
    await unlink(this.motionPath(path)).catch(() => undefined);
    await this.images.removePhoto(base);
    // The same file came twice at once: the first one won
    const other = isDuplicate(error) ? await this.known(hash) : null;
    if (other) return other;
    throw error;
  }

  private async needPlace(bytes: number) {
    if ((await this.space()) + bytes > this.limit) {
      throw new HttpException(
        'The place for photos and videos is full: delete some, or ask the owner for more',
        HttpStatus.INSUFFICIENT_STORAGE,
      );
    }
  }

  /** The fields to write. The season of a game is not a matter of opinion: it wins. */
  private async links(input: MediaInput) {
    const set: Partial<Media> = {};
    if (input.caption !== undefined) set.caption = input.caption;
    if (input.status !== undefined) set.status = input.status;
    if (input.season !== undefined) set.season = input.season;
    if (input.playerIds !== undefined) {
      set.playerIds = [...new Set(input.playerIds)].map(oid);
    }
    if (input.gameId === null) set.gameId = null;
    if (input.gameId) {
      const game = await this.games
        .findOne({ _id: input.gameId, deletedAt: null })
        .select('season')
        .lean()
        .exec();
      if (!game) throw new NotFoundException(refusal('GAME_NOT_FOUND'));
      set.gameId = oid(input.gameId);
      set.season = game.season;
    }
    return set;
  }

  async find(query: MediaQuery, staff: boolean): Promise<MediaDTO[]> {
    const { limit = MEDIA_PAGE_DEFAULT, offset = 0, sort } = query;
    const conditions = [
      ...(staff ? [] : [await this.visible()]),
      ...(query.id ? [{ _id: oid(query.id) }] : []),
      ...(await this.conditions(query)),
    ];
    const dir = sort === 'old' ? 1 : -1;
    const filter = conditions.length ? { $and: conditions } : {};
    const media =
      query.gameId && sort === 'old'
        ? (
            await this.model
              .aggregate<StoredMedia>([
                { $match: filter },
                IN_PLACE,
                { $sort: { turn: 1, at: 1, _id: 1 } },
                { $skip: offset },
                { $limit: limit },
              ])
              .exec()
          ).map(item => this.model.hydrate(item))
        : await this.model
            .find(filter)
            .sort({ at: dir, _id: dir })
            .skip(offset)
            .limit(limit)
            .exec();
    return this.told(media, staff);
  }

  /** What the filters mean in the base. */
  private async conditions(query: MediaFilters): Promise<object[]> {
    const marks = [
      ...(query.playerIds ?? []).map(id => ({ playerIds: oid(id) })),
      ...(query.tagIds ?? []).map(id => ({ tagIds: oid(id) })),
    ];
    return [
      ...(query.gameId ? [{ gameId: oid(query.gameId) }] : []),
      ...(query.gameNumber
        ? [{ gameId: { $in: await this.gamesOf(query) } }]
        : []),
      ...(query.noGame === undefined
        ? []
        : [{ gameId: query.noGame ? null : { $ne: null } }]),
      ...(query.kind ? [{ kind: query.kind }] : []),
      ...(query.status ? [{ status: query.status }] : []),
      ...(query.untagged ? [UNTAGGED] : []),
      ...(query.undated ? [{ takenAt: null }] : []),
      ...(query.season
        ? [{ season: query.season === 'unknown' ? null : query.season }]
        : []),
      ...(query.from || query.to ? [await this.within(query)] : []),
      ...(marks.length
        ? [{ [query.match === 'any' ? '$or' : '$and']: marks }]
        : []),
    ];
  }

  /** The day of a photo of a game is the day of the game: a messenger takes the day off the photo. */
  private async within({ from, to }: MediaFilters) {
    const days = {
      ...(from ? { $gte: new Date(from) } : {}),
      ...(to ? { $lt: new Date(Date.parse(to) + 24 * HOUR) } : {}),
    };
    const games = await this.games
      .find({ playedAt: days })
      .select('_id')
      .lean()
      .exec();
    return {
      $or: [
        { gameId: { $in: games.map(g => g._id) } },
        { gameId: null, takenAt: days },
      ],
    };
  }

  /**
   * The files by games, else by days, else by seasons (S15.32): a page of albums with the first
   * files of each. The league has under a thousand of them, so they are put in order here.
   */
  async albums(query: MediaAlbumsQuery): Promise<MediaAlbums> {
    const conditions = await this.conditions(query);
    const rows = await this.model
      .aggregate<AlbumRow>([
        ...(conditions.length ? [{ $match: { $and: conditions } }] : []),
        IN_PLACE,
        { $sort: { turn: 1, at: 1, _id: 1 } },
        ALBUMS,
      ])
      .exec();
    const games = await this.games
      .find({ _id: { $in: rows.flatMap(r => r._id.gameId ?? []) } })
      .select(ALBUM_GAME)
      .lean()
      .exec();
    const albums = sortAlbums(albumsOf(rows, games), query.sort);
    const page = albums.slice(query.offset, query.offset + query.limit);
    const shown = await this.model
      .find({
        _id: { $in: page.flatMap(a => a.album.ids.slice(0, MEDIA_ALBUM_ROW)) },
      })
      .exec();
    const files = new Map(
      (await this.told(shown, true)).map(m => [m.id, m] as const),
    );
    return {
      total: albums.length,
      files: albums.reduce((sum, a) => sum + a.album.ids.length, 0),
      albums: page.map(({ album }) => ({
        ...album,
        items: album.ids
          .slice(0, MEDIA_ALBUM_ROW)
          .flatMap(id => files.get(id) ?? []),
      })),
    };
  }

  /** Every game with this number: one of a season, or one of each. */
  private async gamesOf({ gameNumber, season }: MediaFilters) {
    const games = await this.games
      .find({
        number: gameNumber,
        deletedAt: null,
        ...(typeof season === 'number' ? { season } : {}),
      })
      .select('_id')
      .lean()
      .exec();
    return games.map(g => g._id);
  }

  /** What a visitor may see: not hidden, and not of a game that is not published. */
  private async visible() {
    const closed = await this.games
      .find({
        $or: [
          { status: { $ne: EnumGameStatus.Published } },
          { deletedAt: { $ne: null } },
        ],
      })
      .select('_id')
      .lean()
      .exec();
    return {
      status: { $ne: 'hidden' },
      gameId: { $nin: closed.map(g => g._id) },
    };
  }

  /** The preview of each of the games: the chosen one, else the first photo, else a video (S15.21). */
  async covers(
    gameIds: readonly string[],
    staff = false,
  ): Promise<GameCover[]> {
    const count = (kind: Media['kind']) => ({
      $sum: { $cond: [{ $eq: ['$kind', kind] }, 1, 0] },
    });
    const games = await this.games
      .find({
        _id: { $in: gameIds },
        ...(staff ? null : { status: EnumGameStatus.Published }),
        deletedAt: null,
      })
      .select('number status')
      .lean()
      .exec();
    const byId = new Map(games.map(g => [String(g._id), g]));
    const rows = await this.model
      .aggregate<{
        _id: Types.ObjectId;
        photos: number;
        videos: number;
        cover: StoredMedia;
      }>([
        {
          $match: {
            gameId: { $in: games.map(g => g._id) },
            status: { $ne: 'hidden' },
          },
        },
        // 'photo' goes before 'video'
        IN_PLACE,
        { $sort: { cover: -1, kind: 1, turn: 1, at: 1, _id: 1 } },
        {
          $group: {
            _id: '$gameId',
            photos: count('photo'),
            videos: count('video'),
            cover: { $first: '$$ROOT' },
          },
        },
      ])
      .exec();
    return rows.map(({ _id, cover, ...counts }) => ({
      gameId: String(_id),
      ...counts,
      cover: {
        ...(this.model.hydrate(cover).toJSON() as unknown as MediaDTO),
        gameNumber: byId.get(String(_id))?.number ?? null,
        // `<img>` sends no token: the photo of a draft opens by its key
        ...(byId.get(String(_id))?.status !== EnumGameStatus.Published && {
          key: this.keyOf(String(cover._id)),
        }),
      },
    }));
  }

  async folders(): Promise<MediaFolders> {
    const rows = await this.model
      .aggregate<{
        _id: { season: number | null; gameId: Types.ObjectId | null };
        total: number;
      }>([
        { $match: await this.visible() },
        {
          $group: {
            _id: { season: '$season', gameId: '$gameId' },
            total: { $sum: 1 },
          },
        },
      ])
      .exec();
    const games = await this.games
      .find({ _id: { $in: rows.map(r => r._id.gameId).filter(Boolean) } })
      .select('number')
      .lean()
      .exec();
    const numbers = new Map(games.map(g => [String(g._id), g.number]));

    const folders = new Map<number | null, MediaFolders[number]>();
    for (const { _id, total } of rows) {
      const season = _id.season ?? null;
      const folder = folders.get(season) ?? {
        season,
        total: 0,
        noGame: 0,
        games: [],
      };
      folder.total += total;
      const number = _id.gameId && numbers.get(String(_id.gameId));
      if (_id.gameId && number !== undefined) {
        folder.games.push({
          gameId: String(_id.gameId),
          number: number as number,
          total,
        });
      } else {
        folder.noGame += total;
      }
      folders.set(season, folder);
    }
    for (const folder of folders.values()) {
      folder.games.sort((a, b) => a.number - b.number);
    }
    // The unknown year is the last
    return [...folders.values()].sort(
      (a, b) => (b.season ?? 0) - (a.season ?? 0),
    );
  }

  async summary(): Promise<MediaSummary> {
    const [total, hidden, untagged, bytes] = await Promise.all([
      this.model.countDocuments(),
      this.model.countDocuments({ status: 'hidden' }),
      this.model.countDocuments(UNTAGGED),
      this.space(),
    ]);
    return {
      total,
      hidden,
      published: total - hidden,
      untagged,
      bytes,
      limit: this.limit,
    };
  }

  private async space(): Promise<number> {
    const [sum] = await this.model
      .aggregate<{ bytes: number }>([
        { $group: { _id: null, bytes: { $sum: '$bytes' } } },
      ])
      .exec();
    return sum?.bytes ?? 0;
  }

  /**
   * Files without a record and records without a file (S15.12). `apply` erases only the files, and
   * only those older than an hour: a younger one may be a photo that is being added right now.
   */
  async check({ apply }: { apply: boolean }) {
    const records = await this.model
      .find()
      .select('file variants motion')
      .lean<StoredMedia[]>()
      .exec();
    const expected = new Map<string, string>();
    for (const m of records) {
      expected.set(m.file, String(m._id));
      if (m.motion) expected.set(motionOf(m.file), String(m._id));
      for (const { size } of m.variants ?? []) {
        expected.set(`${baseOf(m.file)}-${size}.webp`, String(m._id));
      }
    }
    // The avatars live in a folder of their own and are not of the album
    const files = (await readdir(this.images.dir, { withFileTypes: true }))
      .filter(entry => entry.isFile() && OURS.test(entry.name))
      .map(entry => entry.name);
    const found = new Set(files);
    const extra = files.filter(name => !expected.has(name));
    const lost = new Set(
      [...expected].filter(([name]) => !found.has(name)).map(([, id]) => id),
    );
    let erased = 0;
    if (apply) {
      for (const name of extra) {
        const path = join(this.images.dir, name);
        if (Date.now() - (await stat(path)).mtimeMs < HOUR) continue;
        await unlink(path);
        erased += 1;
      }
    }
    return {
      applied: apply,
      filesWithoutRecord: extra,
      recordsWithoutFile: [...lost],
      erased,
    };
  }

  /** The record, if the asker may see its files: a public one, or the key is right. */
  private async opened(id: string, key?: string) {
    const media = await this.model.findById(id).lean<StoredMedia>().exec();
    return media && (this.keyFits(id, key) || (await this.isPublic(media)))
      ? media
      : null;
  }

  /** Where an uploaded video is and how long it is in bytes; the caller reads the part asked for. */
  async videoFile(id: string, key?: string) {
    const media = await this.opened(id, key);
    const path = media && join(this.images.dir, media.file);
    const info =
      path && isVideoFile(media)
        ? await stat(path).catch(() => undefined)
        : undefined;
    if (!info) throw new NotFoundException('The video is not found');
    return {
      path: path!,
      type: videoType(media!.file),
      size: info.size,
      byKey: !!key,
    };
  }

  /** The moving preview of a video (S15.22), or a photo that moves (S15.23). */
  async openMotion(id: string, key?: string) {
    const media = await this.opened(id, key);
    const path = media?.motion && this.motionPath(media.file);
    if (!path || !(await exists(path))) {
      throw new NotFoundException('The moving preview is not found');
    }
    return { stream: createReadStream(path), byKey: !!key };
  }

  /** The smallest copy not smaller than asked, else the largest; never the original. */
  async openFile(id: string, size: number, key?: string) {
    const media = await this.opened(id, key);
    if (!media?.variants?.length) {
      throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    }
    const copy =
      media.variants.find(v => v.size >= size) ?? media.variants.at(-1)!;
    return {
      stream: createReadStream(
        this.images.copyPath(baseOf(media.file), copy.size),
      ),
      byKey: !!key,
    };
  }

  /**
   * The very file somebody uploaded, byte for byte: only for who keeps the photos, it may hold the
   * place of the shot (S15.14). A video has none here: it is at YouTube.
   */
  async openOriginal(id: string) {
    const media = await this.model.findById(id).lean<StoredMedia>().exec();
    const path = media && join(this.images.dir, media.file);
    if (!path || media.source !== 'upload' || !(await exists(path))) {
      throw new NotFoundException('The original is not found');
    }
    const extension = media.file.split('.').pop()!;
    const type = Object.entries(EXTENSIONS).find(
      ([, e]) => e === extension,
    )?.[0];
    return {
      stream: createReadStream(path),
      type: isVideoFile(media)
        ? videoType(media.file)
        : (type ?? 'application/octet-stream'),
      name: `sfl-${id}.${extension}`,
    };
  }

  private async isPublic(media: StoredMedia) {
    if (media.status === 'hidden') return false;
    if (!media.gameId) return true;
    return !!(await this.games.exists({
      _id: media.gameId,
      status: EnumGameStatus.Published,
      deletedAt: null,
    }));
  }

  /** `<img>` sends no token: a closed photo opens by a key only the server can make. */
  private keyOf(id: string) {
    return createHmac('sha256', this.secret)
      .update(`media:${id}`)
      .digest('hex')
      .slice(0, 32);
  }

  private keyFits(id: string, key: string | undefined) {
    const right = Buffer.from(this.keyOf(id));
    const given = Buffer.from(key ?? '');
    return given.length === right.length && timingSafeEqual(given, right);
  }

  private async forStaff(media: { toJSON(): unknown }): Promise<MediaDTO> {
    return (await this.told([media], true))[0];
  }

  /** The records as they leave the server: with the numbers of their games, for the staff with keys. */
  private async told(
    media: readonly { toJSON(): unknown }[],
    staff: boolean,
  ): Promise<MediaDTO[]> {
    const list = await withGameNumbers(
      this.games,
      media.map(item => item.toJSON() as MediaDTO),
    );
    return staff ? list.map(m => ({ ...m, key: this.keyOf(m.id) })) : list;
  }

  async update(id: string, { cover, ...input }: MediaPatch) {
    const set = await this.links(input);
    if (set.gameId !== undefined) await this.leaveGame([id], set.gameId);
    if (input.gameId === undefined && input.season !== undefined) {
      const stored = await this.model.findById(id).select('gameId').lean();
      if (stored?.gameId) delete set.season;
    }
    const media = await this.model
      .findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after' })
      .exec();
    if (!media) throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    return cover === undefined
      ? this.forStaff(media)
      : this.setCover(media, cover);
  }

  /**
   * The album of a game in the order a person chose (S15.24). The whole order goes at once with the
   * one the person saw: a stale one is refused, so nobody wipes the work of another.
   */
  async order({ gameId, was, ids }: MediaOrderInput): Promise<MediaDTO[]> {
    const album = () =>
      this.find(
        {
          gameId,
          sort: 'old',
          match: 'all',
          all: true,
          limit: MEDIA_PAGE_MAX,
        },
        true,
      );
    const next = ids ?? was;
    if (
      new Set(next).size !== was.length ||
      was.some(id => !next.includes(id))
    ) {
      throw new BadRequestException(
        'The order needs every photo of the game once',
      );
    }
    const now = (await album()).map(m => m.id);
    if (now.join() !== was.join()) {
      throw new ConflictException(
        'The album was changed meanwhile: look at it again',
      );
    }
    await this.model.bulkWrite(
      next.map((id, i) => ({
        updateOne: {
          filter: { _id: oid(id), gameId: oid(gameId) },
          update: ids ? { $set: { place: i + 1 } } : { $unset: { place: 1 } },
        },
      })),
    );
    return album();
  }

  /** The preview and the number are of one game only: in another one it is a photo like the others. */
  private async leaveGame(ids: readonly string[], to: Types.ObjectId | null) {
    await this.model.updateMany(
      { _id: { $in: ids.map(oid) }, gameId: { $ne: to } },
      { $unset: { cover: 1, place: 1 } },
    );
  }

  private async setCover(media: StoredMedia, cover: boolean) {
    const { _id, gameId } = media;
    if (cover && !gameId) {
      throw new BadRequestException(
        'Only a photo of a game can be its preview',
      );
    }
    const change = async () => {
      if (cover) {
        await this.model.updateMany(
          { gameId, cover: true, _id: { $ne: _id } },
          { $unset: { cover: 1 } },
        );
      }
      return this.model
        .findByIdAndUpdate(
          _id,
          cover ? { $set: { cover } } : { $unset: { cover: 1 } },
          { returnDocument: 'after' },
        )
        .exec();
    };
    // Somebody chose another one between the two steps: the later choice wins
    const changed = await change().catch(error => {
      if (isDuplicate(error)) return change();
      throw error;
    });
    if (!changed) throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    return this.forStaff(changed);
  }

  /** Players are added, nobody marked before is lost; a season does not touch photos of games. */
  async bulk({ ids, addPlayerIds, season, ...rest }: MediaBulkInput) {
    const set = await this.links(rest);
    const filter = { _id: { $in: ids.map(oid) } };
    if (set.gameId !== undefined) await this.leaveGame(ids, set.gameId);
    await this.model.updateMany(filter, {
      $set: set,
      ...(addPlayerIds?.length
        ? { $addToSet: { playerIds: { $each: addPlayerIds.map(oid) } } }
        : {}),
    });
    if (season !== undefined) {
      await this.model.updateMany(
        { ...filter, gameId: null },
        { $set: { season } },
      );
    }
  }

  async byIds(ids: readonly string[]) {
    const media = await this.model
      .find({ _id: { $in: ids } })
      .sort({ at: -1, _id: -1 })
      .exec();
    return this.told(media, true);
  }

  /** The bytes of the largest copy: an avatar is cut from a photo of the album (S15.4). */
  async largest(id: string): Promise<Buffer> {
    const media = await this.model.findById(id).lean<StoredMedia>().exec();
    const copy = media?.variants?.at(-1);
    if (!copy) throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    return readFile(this.images.copyPath(baseOf(media!.file), copy.size));
  }

  async delete(id: string) {
    const media = await this.model.findByIdAndDelete(id).exec();
    if (!media) throw new NotFoundException(refusal('PHOTO_NOT_FOUND'));
    await unlink(join(this.images.dir, media.file)).catch(() => undefined);
    if (media.motion) {
      await unlink(this.motionPath(media.file)).catch(() => undefined);
    }
    await this.images.removePhoto(baseOf(media.file));
    return null;
  }

  /**
   * S15.3: photos stored before the copies. `playerId` becomes `playerIds`, the season comes from
   * the game, the copies are made of the stored file. A lost or damaged file is named in
   * `failed` and stays as it is; an exact repeat of another photo keeps no hash (`repeats`).
   */
  async migrate({ apply }: { apply: boolean }, dir = this.images.dir) {
    const old = await this.model.collection
      .find({
        $or: [
          { 'variants.0': { $exists: false } },
          { playerId: { $exists: true } },
        ],
      })
      .toArray();
    const report = {
      applied: apply,
      photos: old.length,
      photosChanged: 0,
      repeats: 0,
      failed: [] as string[],
    };
    if (!apply) return report;

    for (const doc of old) {
      const game = doc.gameId
        ? await this.games.findById(doc.gameId).select('season').lean().exec()
        : null;
      try {
        const content = await readFile(join(dir, doc.file));
        const made = await this.images.storePhoto(
          content,
          baseOf(doc.file),
          dir,
        );
        const hash = createHash('sha256').update(content).digest('hex');
        const repeat = await this.model.exists({ hash, _id: { $ne: doc._id } });
        if (repeat) report.repeats += 1;
        await this.model.collection.updateOne(
          { _id: doc._id },
          {
            $set: {
              kind: 'photo',
              source: 'upload',
              status: doc.status ?? 'published',
              variants: made.variants,
              bytes: made.bytes + content.length,
              takenAt: made.takenAt,
              at: doc.at ?? made.takenAt ?? doc.createdAt,
              season: game?.season ?? doc.season ?? seasonByDate(made.takenAt),
              playerIds: doc.playerIds ?? (doc.playerId ? [doc.playerId] : []),
              ...(repeat ? {} : { hash }),
            },
            $unset: { playerId: '', mime: '', size: '' },
          },
        );
        report.photosChanged += 1;
      } catch {
        report.failed.push(String(doc._id));
      }
    }
    return report;
  }
}

const isVideoFile = (media: Pick<Media, 'kind' | 'source'>) =>
  media.kind === 'video' && media.source === 'upload';

const videoType = (file: string) =>
  VIDEO_TYPES[file.split('.').pop() as VideoFormat];

/** A video without a picture: a dark one of its shape, the sign of a video is drawn over it. */
const plainPicture = ({ width, height }: { width: number; height: number }) =>
  sharp({ create: { width, height, channels: 3, background: '#1d1d1b' } })
    .png()
    .toBuffer();

const UNTAGGED = { 'tagIds.0': { $exists: false } };

/** The camera knows the day, so the season is known without a person. */
function seasonByDate(date: Date | null): number | null {
  const season = date && seasonOf(date);
  return season && season >= FIRST_SEASON ? season : null;
}
