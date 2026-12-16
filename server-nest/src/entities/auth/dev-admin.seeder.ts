import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Role } from '../roles';
import { User } from '../users';
import { isDevelopment } from './dev-only';

/**
 * Local development only: makes sure that an ADMIN exists, so that
 * `POST /auth/dev-sign-in` has someone to sign in as, even on a copy of
 * production whose administrators sign in with Google (S8.19).
 *
 * It never runs in production (see `isDevelopment`). Existing users are not
 * touched.
 */
@Injectable()
export class DevAdminSeeder implements OnApplicationBootstrap {
  private readonly logger = new Logger(DevAdminSeeder.name);

  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    @InjectModel(Role.name) private roleModel: Model<Role>,
    private configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!isDevelopment(this.configService)) return;

    const role =
      (await this.roleModel.findOne({ name: 'ADMIN' }).exec()) ??
      (await this.roleModel.create({
        name: 'ADMIN',
        description: 'League administrator',
      }));

    if (await this.userModel.exists({ roles: role._id as never }).exec()) {
      return;
    }

    await this.userModel.create({
      name: 'Admin',
      surname: 'Dev',
      roles: [role._id as never],
    });
    this.logger.log('Development admin created: sign in with "Dev sign-in"');
  }
}
