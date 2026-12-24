import { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Model, Types } from 'mongoose';
import { MediaService } from '../entities/media/media.service';
import { namesOf } from '../entities/tags/tag.schema';
import { detectImageType, EXTENSIONS } from '../shared/images/image-type';
import { ImagesService } from '../shared/images/images.service';
import type { PictureSource } from './pictures';
import { makePng } from './png';

/** Films of the Blender Foundation: free, and they stay on YouTube. */
const VIDEOS = ['aqz-KE-bpKQ', 'eRsGyueVLvQ', 'R6MlUcmOul8'];

const TAGS = [
  {
    label: 'lastGameOfTheSeason',
    aliases: ['finalGame'],
    description: 'The game that closes a season',
  },
  { label: 'firstGameOfTheSeason', aliases: ['opener'] },
  { label: 'rain', aliases: ['wetPitch'] },
  { label: 'teamPhoto' },
  { label: 'celebration' },
  { label: 'warmUp' },
  { label: 'archive', description: 'Photos without a game' },
  { label: 'veteran', description: 'Plays since the first season here' },
  { label: 'newcomer', description: 'The first season in the league' },
] as const;
type TagLabel = (typeof TAGS)[number]['label'];

/** Names of files no upload can get: they are random there. */
const FILES = '5eed0000-0000-4000-8000-';
const OURS = new RegExp(`^(${FILES}|seed-\\d+[.-])`);
const fileKey = (i: number) => FILES + i.toString(16).padStart(12, '0');

const WITH_PHOTO = 24;

interface SeedGame {
  id: string;
  season: number;
  number: number;
  playedAt: Date;
}

export interface SeedMediaInput {
  people: readonly { id: string; nickname: string; from: number; to: number }[];
  /** The published games, the oldest first. */
  played: readonly SeedGame[];
  draft: SeedGame;
  squadOf: (gameId: string) => string[];
  userId: (personIndex: number) => Types.UUID;
  seasons: readonly number[];
  mediaDir: string;
  mediaId: (i: number) => Types.ObjectId;
  tagId: (i: number) => Types.ObjectId;
  /** Without it every picture is drawn here: no network. */
  pictures?: PictureSource;
}

interface Item {
  url: string;
  videoId?: string;
  caption: string;
  game?: SeedGame;
  playerIds?: string[];
  season?: number | null;
  tags?: TagLabel[];
  hidden?: boolean;
  at: Date;
}

const plus = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60_000);

/** Tags, photos, videos and avatars of the local league (S15.13). */
export async function seedMedia(
  app: INestApplicationContext,
  input: SeedMediaInput,
) {
  const { people, played, seasons, mediaDir } = input;
  const model = (name: string) =>
    app.get<Model<any>>(getModelToken(name), { strict: false });
  const images = app.get(ImagesService, { strict: false });

  await mkdir(join(mediaDir, 'avatars'), { recursive: true });
  for (const dir of [mediaDir, join(mediaDir, 'avatars')]) {
    for (const name of await readdir(dir)) {
      if (OURS.test(name)) await unlink(join(dir, name));
    }
  }

  const stamp = played[0].playedAt;
  const tagIds = new Map<TagLabel, Types.ObjectId>();
  await model('Tag').insertMany(
    TAGS.map((tag, i) => {
      const aliases = 'aliases' in tag ? [...tag.aliases] : [];
      tagIds.set(tag.label, input.tagId(i + 1));
      return {
        _id: input.tagId(i + 1),
        label: tag.label,
        aliases,
        description: 'description' in tag ? tag.description : '',
        names: namesOf(tag.label, aliases),
        createdAt: stamp,
        updatedAt: stamp,
      };
    }),
  );
  const ids = (labels: readonly TagLabel[]) => labels.map(l => tagIds.get(l)!);
  const mark = (name: 'Game' | 'Player', label: TagLabel, list: string[]) =>
    model(name).updateMany(
      { _id: { $in: list } },
      { $push: { tagIds: tagIds.get(label) } },
    );

  const ofSeason = (season: number) => played.filter(g => g.season === season);
  const current = seasons[seasons.length - 1];
  // The current season is not over: it has no last game yet
  const over = seasons.filter(s => s !== current);
  const last = over.map(s => ofSeason(s).at(-1)!);
  await mark('Game', 'firstGameOfTheSeason', [
    ...seasons.map(s => ofSeason(s)[0].id),
  ]);
  await mark(
    'Game',
    'lastGameOfTheSeason',
    last.map(g => g.id),
  );
  await mark(
    'Game',
    'rain',
    played.filter((_, i) => i % 9 === 4).map(g => g.id),
  );
  const who = (fits: (p: (typeof people)[number]) => boolean) =>
    people.filter(fits).map(p => p.id);
  await mark(
    'Player',
    'veteran',
    who(p => p.from <= seasons[0] && p.to === current),
  );
  await mark(
    'Player',
    'newcomer',
    who(p => p.from === current),
  );

  const items = listOf(input, last, current);
  const source: PictureSource = input.pictures ?? (async () => null);
  let drawn = 0;
  const picture = async (url: string, i: number) => {
    const found = await source(url);
    if (!found) drawn += 1;
    return found ?? draw(i);
  };

  const contents = await inGroups(items, (item, i) => picture(item.url, i));
  const media = [];
  for (const [i, item] of items.entries()) {
    const file = `${fileKey(i + 1)}.${EXTENSIONS[detectImageType(contents[i])!]}`;
    await writeFile(join(mediaDir, file), contents[i]);
    media.push({
      _id: input.mediaId(i + 1),
      file,
      caption: item.caption,
      status: item.hidden ? 'hidden' : 'published',
      gameId: item.game ? new Types.ObjectId(item.game.id) : null,
      playerIds: (item.playerIds ?? []).map(id => new Types.ObjectId(id)),
      season: item.game?.season ?? item.season ?? null,
      ...(item.tags?.length ? { tagIds: ids(item.tags) } : {}),
      at: item.at,
      createdAt: item.at,
      updatedAt: item.at,
    });
  }
  await model('Media').insertMany(media);
  // The copies are made by the code of the server
  const report = await app
    .get(MediaService, { strict: false })
    .migrate({ apply: true }, mediaDir);
  if (report.failed.length) {
    throw new Error(`Photos of the seed are not read: ${report.failed}`);
  }
  // That code knows only photos
  for (const [i, { videoId }] of items.entries()) {
    if (!videoId) continue;
    await model('Media').collection.updateOne(
      { _id: input.mediaId(i + 1) },
      {
        $set: {
          kind: 'video',
          source: 'youtube',
          videoId,
          hash: `youtube:${videoId}`,
        },
      },
    );
  }

  // ---- Avatars: drawn faces, no photo of a real person. Every third player keeps the letters ----
  const faces = people
    .map((p, i) => ({ id: p.id, i }))
    .filter(({ i }) => i % 3 !== 2)
    .slice(0, WITH_PHOTO);
  const face = (seed: string) =>
    `https://api.dicebear.com/9.x/avataaars/png?seed=${seed}&size=256`;
  const portraits = await inGroups(faces, ({ i }) =>
    picture(face(`sfl-${i}`), i),
  );
  for (const [n, { id }] of faces.entries()) {
    const photo = await images.storeAvatar(portraits[n], undefined, {
      key: fileKey(n + 1),
      dir: mediaDir,
    });
    await model('Player').updateOne({ _id: id }, { $set: { photo } });
  }
  // One person has an own photo too: it is shown before the one of the admin
  const avatar = await images.storeAvatar(
    await picture(face('sfl-own'), 99),
    undefined,
    { key: fileKey(1000), dir: mediaDir },
  );
  await model('User').updateOne(
    { _id: input.userId(faces[0].i) },
    { $set: { avatar } },
    // The seed has no clock
    { timestamps: false },
  );

  return {
    media: items.length,
    videos: items.filter(i => i.videoId).length,
    tags: TAGS.length,
    avatars: faces.length + 1,
    /** How many pictures are plain colours: the network gave nothing. */
    drawnPictures: drawn,
  };
}

/** Every case the pages show: a game with many, with one, no game, no year, hidden, a draft. */
function listOf(
  { people, played, draft, squadOf, seasons }: SeedMediaInput,
  lastGames: readonly SeedGame[],
  current: number,
): Item[] {
  let photos = 0;
  const photo = () => {
    const i = photos++;
    // Every fifth stands: the grid and the viewer must hold both
    const [width, height] = i % 5 === 4 ? [853, 1280] : [1280, 853];
    return { url: `https://picsum.photos/id/${10 + i}/${width}/${height}.jpg` };
  };
  const video = (n: number) => ({
    url: `https://i.ytimg.com/vi/${VIDEOS[n]}/hqdefault.jpg`,
    videoId: VIDEOS[n],
  });
  const shots: { caption: string; tags?: TagLabel[] }[] = [
    { caption: 'Both teams before the game', tags: ['teamPhoto'] },
    { caption: 'After the goal', tags: ['celebration'] },
    // Neither a caption nor a tag: the queue «untagged» of the admin
    { caption: '' },
  ];
  const recent = played.slice(-8);
  const newest = recent[recent.length - 1];
  const items: Item[] = [
    ...recent.flatMap(game =>
      shots.map((shot, n) => ({
        ...photo(),
        ...shot,
        game,
        playerIds: n === 2 ? [] : squadOf(game.id).slice(n * 3, n * 3 + 3),
        at: plus(game.playedAt, n * 30),
      })),
    ),
    ...lastGames.flatMap(game =>
      [0, 1].map(n => ({
        ...photo(),
        caption: n ? 'The last whistle' : 'Warm-up',
        tags: (n ? ['celebration'] : ['warmUp']) as TagLabel[],
        game,
        playerIds: squadOf(game.id).slice(0, 2),
        at: plus(game.playedAt, n * 60),
      })),
    ),
    ...seasons.map(season => ({
      ...photo(),
      caption: `The league, season ${season - 1}/${String(season).slice(2)}`,
      tags: ['archive', 'teamPhoto'] as TagLabel[],
      season,
      at: new Date(Date.UTC(season - 1, 11, 20)),
    })),
    ...[1, 2].map(n => ({
      ...photo(),
      caption: `An old photo ${n}, the year is not known`,
      tags: ['archive'] as TagLabel[],
      season: null,
      at: new Date(Date.UTC(2015, n, 1)),
    })),
    ...[0, 7].map(p => ({
      ...photo(),
      caption: `${people[p].nickname}, portrait`,
      playerIds: [people[p].id],
      season: current,
      at: plus(newest.playedAt, -600 - p),
    })),
    {
      ...photo(),
      caption: 'Hidden: only the staff sees it',
      game: newest,
      hidden: true,
      at: plus(newest.playedAt, 100),
    },
    {
      ...photo(),
      caption: 'A photo of the draft',
      game: draft,
      at: draft.playedAt,
    },
    {
      ...video(0),
      caption: 'The goals of the game',
      game: newest,
      tags: ['celebration'],
      at: plus(newest.playedAt, 120),
    },
    {
      ...video(1),
      caption: 'The last game, the review',
      game: lastGames[lastGames.length - 1],
      at: plus(lastGames[lastGames.length - 1].playedAt, 120),
    },
    {
      ...video(2),
      caption: 'A film about the league',
      tags: ['archive'],
      season: seasons[0],
      at: new Date(Date.UTC(seasons[0] - 1, 11, 21)),
    },
  ];
  return items;
}

/** Six at once: quick, and polite to the free services. */
async function inGroups<T, R>(
  list: readonly T[],
  work: (item: T, i: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = [];
  for (let from = 0; from < list.length; from += 6) {
    const group = list.slice(from, from + 6);
    out.push(...(await Promise.all(group.map((x, n) => work(x, from + n)))));
  }
  return out;
}

const draw = (i: number) =>
  makePng(320, 200, (x, y) => [
    (40 + i * 37 + (x >> 2)) % 256,
    (90 + i * 53 + (y >> 1)) % 256,
    (160 + i * 29 + ((x + y) >> 3)) % 256,
  ]);
