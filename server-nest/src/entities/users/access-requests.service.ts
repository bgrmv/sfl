import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type {
  AccessRequest as AccessRequestDTO,
  AccessRequestInput,
  AdminUser,
  AssignableRole,
} from '@sfl/schemas';
import { Model } from 'mongoose';

import { AccessRequest } from './access-request.schema';
import { IUser, User } from './users.schema';
import { UsersService } from './users.service';

@Injectable()
export class AccessRequestsService {
  constructor(
    @InjectModel(AccessRequest.name)
    private readonly requests: Model<AccessRequest>,
    @InjectModel(User.name) private readonly users: Model<IUser>,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Keeps the request; a repeat of the same address replaces it. The address
   * of an existing account is not queued, and the answer is the same, so the
   * form tells nobody who has an account.
   */
  async create(input: AccessRequestInput): Promise<{ received: true }> {
    if (!(await this.users.exists({ email: input.email }).exec())) {
      const { nickname, ...fields } = input;
      await this.requests
        .updateOne(
          { email: input.email },
          {
            $set: { ...fields, ...(nickname ? { nickname } : {}) },
            ...(nickname ? {} : { $unset: { nickname: '' } }),
            $currentDate: { createdAt: true },
          },
          { upsert: true, timestamps: false },
        )
        .exec();
    }
    return { received: true };
  }

  async list(): Promise<AccessRequestDTO[]> {
    const rows = await this.requests.find().sort({ createdAt: 1 }).lean();
    return rows.map(r => ({
      id: String(r._id),
      name: r.name,
      surname: r.surname,
      nickname: r.nickname ?? null,
      email: r.email,
      createdAt: new Date(r.createdAt ?? Date.now()).toISOString(),
    }));
  }

  /**
   * Lets the person in as an invite does (S10.93): the account with the role.
   * A nickname taken by another person is left out; the admin sets another one
   * on the card.
   */
  async approve(
    id: string,
    role: AssignableRole,
    actor: { roles: string[] },
  ): Promise<AdminUser> {
    const request = await this.requests.findById(id).lean();
    if (!request) throw new NotFoundException('The request is not found');

    const row = await this.usersService.invite(
      {
        name: request.name,
        surname: request.surname,
        email: request.email,
        role,
      },
      actor,
    );
    if (
      request.nickname &&
      !(await this.users
        .exists({ nickname: request.nickname })
        .collation({ locale: 'en', strength: 2 })
        .exec())
    ) {
      await this.users
        .updateOne(
          { email: request.email },
          { $set: { nickname: request.nickname } },
        )
        .exec();
    }
    await this.requests.deleteOne({ _id: request._id }).exec();
    return row;
  }

  async reject(id: string): Promise<void> {
    const res = await this.requests.deleteOne({ _id: id }).exec();
    if (!res.deletedCount) {
      throw new NotFoundException('The request is not found');
    }
  }
}
