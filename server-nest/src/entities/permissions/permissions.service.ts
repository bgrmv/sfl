import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { hasAtLeast } from '@sfl/domain';
import {
  PERMISSION_KEYS,
  PERMISSIONS,
  type Permission as PermissionRow,
  type PermissionKey,
  type PermissionRole,
} from '@sfl/schemas';
import { Model } from 'mongoose';

import { Permission } from './permission.schema';

const isKey = (key: string): key is PermissionKey => key in PERMISSIONS;

/**
 * The thresholds of the actions (ADR 0030): the catalog of the code gives the keys
 * and the defaults, the collection `permissions` what the owner moved. Read once and
 * kept in memory; a save resets the copy, so a change works from the next request.
 */
@Injectable()
export class PermissionsService {
  private cache: Promise<Map<string, PermissionRole>> | null = null;

  constructor(
    @InjectModel(Permission.name) private readonly model: Model<Permission>,
  ) {}

  private stored(): Promise<Map<string, PermissionRole>> {
    this.cache ??= this.model
      .find()
      .lean()
      .exec()
      .then(rows => new Map(rows.map(r => [String(r._id), r.min])))
      .catch(error => {
        this.cache = null;
        throw error;
      });
    return this.cache;
  }

  /** The threshold in force: a fixed action stays at ADMIN whatever is stored. */
  async threshold(key: PermissionKey): Promise<PermissionRole> {
    const item: { min: PermissionRole; fixed?: boolean } = PERMISSIONS[key];
    if (item.fixed) return item.min;
    return (await this.stored()).get(key) ?? item.min;
  }

  async allows(roles: readonly string[], key: PermissionKey): Promise<boolean> {
    return hasAtLeast(roles, await this.threshold(key));
  }

  /** The keys open to a person with these roles. */
  async keysOf(roles: readonly string[]): Promise<PermissionKey[]> {
    const open: PermissionKey[] = [];
    for (const key of PERMISSION_KEYS) {
      if (await this.allows(roles, key)) open.push(key);
    }
    return open;
  }

  async list(): Promise<PermissionRow[]> {
    return Promise.all(PERMISSION_KEYS.map(key => this.row(key)));
  }

  private async row(key: PermissionKey): Promise<PermissionRow> {
    const item: { label: string; min: PermissionRole; fixed?: boolean } =
      PERMISSIONS[key];
    return {
      key,
      label: item.label,
      min: await this.threshold(key),
      default: item.min,
      fixed: !!item.fixed,
    };
  }

  async set(key: string, min: PermissionRole): Promise<PermissionRow> {
    if (!isKey(key)) throw new NotFoundException('Unknown action');
    if ((PERMISSIONS[key] as { fixed?: boolean }).fixed) {
      throw new BadRequestException('This action stays with the admin');
    }
    await this.model
      .updateOne({ _id: key }, { $set: { min } }, { upsert: true })
      .exec();
    this.cache = null;
    return this.row(key);
  }

  /** `ensure-permissions`: the missing keys get their defaults, the stored ones stay. */
  async ensure({ apply }: { apply: boolean }) {
    const present = await this.stored();
    const missing = PERMISSION_KEYS.filter(key => !present.has(key));
    const created: string[] = [];
    if (apply) {
      for (const key of missing) {
        const res = await this.model
          .updateOne(
            { _id: key },
            { $setOnInsert: { min: PERMISSIONS[key].min } },
            { upsert: true },
          )
          .exec();
        if (res.upsertedCount) created.push(key);
      }
      this.cache = null;
    }
    return { applied: apply, missing, created };
  }
}
