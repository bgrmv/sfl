import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  gameTag,
  gameTagSlug,
  normalizeTagLabel,
  readGameTag,
  tagSlug,
} from '@sfl/domain';
import type {
  MediaDTO,
  TagDTO,
  TagInput,
  TagPageDTO,
  TagPatch,
} from '@sfl/schemas';
import { Model, Types } from 'mongoose';

import { EnumGameStatus, Game } from '../games/game.schema';
import { withGameNumbers } from '../media/game-numbers';
import { Media } from '../media/media.schema';
import { Player } from '../players/players.schema';
import { playerNames, type PlayerNames } from '../players/utils/player-names';
import { TransactionService } from '../statistics/transaction.service';
import { namesOf, Tag } from './tag.schema';
import { refusal } from 'src/shared/utils/refusal';

/** What carries tags. */
export type Tagged = 'games' | 'players' | 'media';
type Counts = Record<Tagged, number>;
type StoredTag = Tag & { _id: Types.ObjectId };

const NAMES: Record<Tagged, string> = {
  games: 'Game',
  players: 'Player',
  media: 'Photo',
};
const KINDS = Object.keys(NAMES) as Tagged[];
const PUBLIC_MEDIA = { status: { $ne: 'hidden' } } as const;
const PUBLIC_GAME = { status: EnumGameStatus.Published, deletedAt: null };

const isDuplicate = (error: unknown) =>
  (error as { code?: number })?.code === 11000;

function ownTag(name: string) {
  const { season, number } = readGameTag(name) ?? {};
  if (!season) return null;
  const slug = gameTagSlug(season, number);
  return {
    of: { season, ...(number ? { number } : {}) },
    shown: {
      id: slug,
      label: gameTag(season, number),
      slug,
      aliases: [],
      description: '',
    },
  };
}

@Injectable()
export class TagsService {
  private readonly models: Record<Tagged, Model<any>>;

  constructor(
    @InjectModel(Tag.name) private readonly model: Model<Tag>,
    @InjectModel(Game.name) private readonly games: Model<Game>,
    @InjectModel(Player.name) private readonly players: Model<Player>,
    @InjectModel(Media.name) private readonly media: Model<Media>,
    private readonly transactions: TransactionService,
  ) {
    this.models = { games, players, media };
  }

  /** Every tag for who keeps them; for a visitor only the tags of what is published. */
  async list(all: boolean): Promise<TagDTO[]> {
    const [tags, counts] = await Promise.all([
      this.model.find().sort({ names: 1 }).lean<StoredTag[]>().exec(),
      this.counts(all),
    ]);
    return tags
      .map(tag => this.shown(tag, counts))
      .filter(tag => all || KINDS.some(kind => tag.counts[kind] > 0))
      .sort((a, b) => a.slug.localeCompare(b.slug));
  }

  /**
   * What a visitor finds by a tag, by its name or an alias. The own tag of a season or a game
   * (S15.26) is not stored: its games and photos are found by the season and the number (S15.29).
   */
  async page(name: string): Promise<TagPageDTO> {
    const tag = await this.model
      .findOne({ names: tagSlug(name) })
      .lean<StoredTag>()
      .exec();
    const own = tag ? null : ownTag(name);
    if (!tag && !own) throw new NotFoundException(refusal('TAG_NOT_FOUND'));
    const carried = tag ? { tagIds: tag._id } : own!.of;
    // A photo has no number of the game, only its id
    const ofMedia = own?.of.number
      ? { gameId: { $in: await this.games.distinct('_id', own.of) } }
      : carried;

    const [games, players, media] = await Promise.all([
      this.games
        .find({ ...carried, ...PUBLIC_GAME })
        .select('number season playedAt teams metadata.score')
        .sort({ playedAt: -1 })
        .lean<any[]>()
        .exec(),
      tag
        ? this.players
            .find({ tagIds: tag._id })
            .select('number')
            .lean<any[]>()
            .exec()
        : [],
      this.media
        .find({ ...ofMedia, ...PUBLIC_MEDIA })
        .sort({ at: -1 })
        .exec(),
    ]);
    const open = await this.publicGameIds(media.map(m => m.gameId));
    const shownMedia = media.filter(
      m => !m.gameId || open.has(String(m.gameId)),
    );

    // A tag of drafts only: its very name may tell what is not published yet
    if (!games.length && !players.length && !shownMedia.length) {
      throw new NotFoundException(refusal('TAG_NOT_FOUND'));
    }
    const names = players.length
      ? await playerNames(this.players)
      : new Map<string, PlayerNames>();
    return {
      tag: {
        ...(tag ? this.base(tag) : own!.shown),
        counts: {
          games: games.length,
          players: players.length,
          media: shownMedia.length,
        },
      },
      games: games.map(g => ({
        id: String(g._id),
        number: g.number,
        season: g.season,
        playedAt: new Date(g.playedAt).toISOString(),
        teams: (g.teams ?? []).map(
          (team: { name: string; color: string }, i: number) => ({
            name: team.name,
            color: team.color,
            goals: g.metadata?.score?.[i] ?? null,
          }),
        ),
      })),
      players: players
        .map(p => ({
          id: String(p._id),
          displayName: names.get(String(p._id))?.displayName ?? '',
          ...(p.number ? { number: p.number } : {}),
        }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      media: await withGameNumbers(
        this.games,
        shownMedia.map(m => m.toJSON() as unknown as MediaDTO),
      ),
    };
  }

  /** Of a published game or season: the head of its page may tell its name. */
  async ownTag(name: string) {
    const own = ownTag(name);
    const open =
      own && (await this.games.exists({ ...own.of, ...PUBLIC_GAME }).exec());
    return open ? own.shown : null;
  }

  async create(input: TagInput): Promise<TagDTO> {
    const label = this.labelOf(input.label);
    const aliases = this.aliasesOf(label, input.aliases ?? []);
    const tag = await this.unique(() =>
      this.model.create({
        label,
        aliases,
        description: input.description ?? '',
        names: namesOf(label, aliases),
      }),
    );
    return this.one(tag._id);
  }

  /** A rename touches one document; the old name stays as an alias, so old links work. */
  async update(id: string, patch: TagPatch): Promise<TagDTO> {
    const tag = await this.stored(id);
    const label = patch.label ? this.labelOf(patch.label) : tag.label;
    const aliases = this.aliasesOf(label, [
      ...(patch.aliases ?? tag.aliases),
      ...(tagSlug(label) === tagSlug(tag.label) ? [] : [tag.label]),
    ]);
    await this.unique(() =>
      this.model
        .updateOne(
          { _id: tag._id },
          {
            $set: {
              label,
              aliases,
              names: namesOf(label, aliases),
              ...(patch.description === undefined
                ? {}
                : { description: patch.description }),
            },
          },
        )
        .exec(),
    );
    return this.one(tag._id);
  }

  async delete(id: string): Promise<null> {
    const tag = await this.stored(id);
    await this.transactions.run(async session => {
      for (const kind of KINDS) {
        await this.models[kind].updateMany(
          { tagIds: tag._id },
          { $pull: { tagIds: tag._id } },
          { session, timestamps: false },
        );
      }
      await this.model.deleteOne({ _id: tag._id }, { session });
    });
    return null;
  }

  /** The tag `id` goes into `into`: its links move, its names become aliases. */
  async merge(id: string, into: string): Promise<TagDTO> {
    if (id === into) {
      throw new BadRequestException('A tag cannot be merged into itself');
    }
    const [from, target] = [await this.stored(id), await this.stored(into)];
    const aliases = this.aliasesOf(target.label, [
      ...target.aliases,
      from.label,
      ...from.aliases,
    ]);
    await this.transactions.run(async session => {
      for (const kind of KINDS) {
        const model = this.models[kind];
        const options = { session, timestamps: false };
        // Two steps: one update may not add to a list and take from it at once
        await model.updateMany(
          { tagIds: from._id },
          { $addToSet: { tagIds: target._id } },
          options,
        );
        await model.updateMany(
          { tagIds: from._id },
          { $pull: { tagIds: from._id } },
          options,
        );
      }
      // First the source goes: its names are unique, the target takes them
      await this.model.deleteOne({ _id: from._id }, { session });
      await this.model.updateOne(
        { _id: target._id },
        { $set: { aliases, names: namesOf(target.label, aliases) } },
        { session },
      );
    });
    return this.one(target._id);
  }

  /** The tags are added to what the photos have; the names may be new (S15.10). */
  async addToMedia(ids: readonly string[], raw: readonly string[]) {
    const labels = raw.map(name => this.labelOf(name));
    const tagIds: Types.ObjectId[] = [];
    for (const label of labels) {
      tagIds.push((await this.findOrCreate(label))._id);
    }
    await this.media.updateMany(
      { _id: { $in: ids } },
      { $addToSet: { tagIds: { $each: tagIds } } },
    );
  }

  /** The whole list of the tags of a record: known names give their tags, new ones make them. */
  async put(kind: Tagged, id: string, raw: readonly string[]) {
    const labels = raw.map(name => this.labelOf(name));
    const filter =
      kind === 'games' ? { _id: id, deletedAt: null } : { _id: id };
    if (!(await this.models[kind].exists(filter))) {
      throw new NotFoundException(`${NAMES[kind]} is not found`);
    }

    const tags = new Map<string, StoredTag>();
    for (const label of labels) {
      const tag = await this.findOrCreate(label);
      tags.set(String(tag._id), tag);
    }
    const list = [...tags.values()];
    await this.models[kind].updateOne(
      filter,
      { $set: { tagIds: list.map(tag => tag._id) } },
      { timestamps: false },
    );
    const counts = await this.counts(true);
    return list.map(tag => this.shown(tag, counts));
  }

  private async findOrCreate(label: string): Promise<StoredTag> {
    const find = () =>
      this.model
        .findOne({ names: tagSlug(label) })
        .lean<StoredTag>()
        .exec();
    const known = await find();
    if (known) return known;
    try {
      const made = await this.model.create({
        label,
        names: namesOf(label, []),
      });
      return made.toObject() as StoredTag;
    } catch (error) {
      // Somebody made it a moment ago
      const other = isDuplicate(error) ? await find() : null;
      if (!other) throw error;
      return other;
    }
  }

  private async stored(id: string): Promise<StoredTag> {
    const tag = await this.model.findById(id).lean<StoredTag>().exec();
    if (!tag) throw new NotFoundException(refusal('TAG_NOT_FOUND'));
    return tag;
  }

  private async one(id: Types.ObjectId): Promise<TagDTO> {
    return this.shown(await this.stored(String(id)), await this.counts(true));
  }

  private labelOf(raw: string): string {
    const label = normalizeTagLabel(raw);
    if (!label) {
      throw new BadRequestException(
        `"${raw}" is not a tag: English letters and digits, 2 to 40`,
      );
    }
    return label;
  }

  /** The aliases without repeats and without the label itself. */
  private aliasesOf(label: string, raw: readonly string[]): string[] {
    const own = tagSlug(label);
    const list = new Map<string, string>();
    for (const name of raw) {
      const alias = this.labelOf(name);
      const slug = tagSlug(alias);
      if (slug !== own && !list.has(slug)) list.set(slug, alias);
    }
    return [...list.values()];
  }

  private async unique<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      throw new ConflictException(
        'Another tag has this name or alias: merge the two tags instead',
      );
    }
  }

  private base(tag: StoredTag) {
    return {
      id: String(tag._id),
      label: tag.label,
      slug: tagSlug(tag.label),
      aliases: tag.aliases ?? [],
      description: tag.description ?? '',
    };
  }

  private shown(tag: StoredTag, counts: Map<string, Counts>): TagDTO {
    return {
      ...this.base(tag),
      counts: counts.get(String(tag._id)) ?? { games: 0, players: 0, media: 0 },
    };
  }

  /** How many records carry each tag. */
  private async counts(all: boolean): Promise<Map<string, Counts>> {
    const [games, players, media] = await Promise.all([
      this.tally(this.games, all ? { deletedAt: null } : PUBLIC_GAME),
      this.tally(this.players, {}),
      all ? this.tally(this.media, {}) : this.publicMediaTally(),
    ]);
    const counts = new Map<string, Counts>();
    const found = { games, players, media };
    for (const kind of KINDS) {
      for (const [id, n] of found[kind]) {
        const row = counts.get(id) ?? { games: 0, players: 0, media: 0 };
        row[kind] = n;
        counts.set(id, row);
      }
    }
    return counts;
  }

  private async tally(model: Model<any>, match: object) {
    const rows = await model
      .aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { ...match, 'tagIds.0': { $exists: true } } },
        { $unwind: '$tagIds' },
        { $group: { _id: '$tagIds', n: { $sum: 1 } } },
      ])
      .exec();
    return new Map(rows.map(r => [String(r._id), r.n]));
  }

  private async publicMediaTally() {
    const rows = await this.media
      .find({ 'tagIds.0': { $exists: true }, ...PUBLIC_MEDIA })
      .select('gameId tagIds')
      .lean<{ gameId: Types.ObjectId | null; tagIds: Types.ObjectId[] }[]>()
      .exec();
    const open = await this.publicGameIds(rows.map(r => r.gameId));
    const tally = new Map<string, number>();
    for (const row of rows) {
      if (row.gameId && !open.has(String(row.gameId))) continue;
      for (const id of row.tagIds.map(String)) {
        tally.set(id, (tally.get(id) ?? 0) + 1);
      }
    }
    return tally;
  }

  /** Which of these games a visitor may see. */
  private async publicGameIds(ids: readonly (Types.ObjectId | null)[]) {
    const wanted = ids.filter(id => id !== null && id !== undefined);
    if (!wanted.length) return new Set<string>();
    const open = await this.games
      .find({ _id: { $in: wanted }, ...PUBLIC_GAME })
      .select('_id')
      .lean()
      .exec();
    return new Set(open.map(g => String(g._id)));
  }
}
