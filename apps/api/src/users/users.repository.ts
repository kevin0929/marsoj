import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { mongo, type Model } from 'mongoose';
import { User, UserRole, UserStatus } from './user.schema';

export type InitialAdminResult =
  'created' | 'already-seeded' | 'username-taken';

@Injectable()
export class UsersRepository {
  constructor(@InjectModel(User.name) private readonly users: Model<User>) {}

  async hasInitialAdministrator(): Promise<boolean> {
    // A seed must verify that the unique indexes are ready before it can succeed.
    await this.users.init();

    return Boolean(
      await this.users.exists({
        $or: [{ initialAdmin: true }, { role: UserRole.Admin }],
      }),
    );
  }

  async createInitialAdministrator({
    username,
    displayName,
    passwordHash,
  }: Pick<
    User,
    'username' | 'displayName' | 'passwordHash'
  >): Promise<InitialAdminResult> {
    if (await this.hasInitialAdministrator()) {
      return 'already-seeded';
    }

    try {
      await this.users.create({
        username,
        displayName,
        passwordHash,
        role: UserRole.Admin,
        status: UserStatus.Active,
        initialAdmin: true,
      });
      return 'created';
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) {
        throw error;
      }

      return (await this.hasInitialAdministrator())
        ? 'already-seeded'
        : 'username-taken';
    }
  }
}
