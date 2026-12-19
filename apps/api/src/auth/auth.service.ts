import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, createHash } from 'node:crypto';
import { type Model, Types } from 'mongoose';
import { verify } from 'argon2';
import { AuthSession } from './auth-session.schema';
import { User, UserStatus } from '../users/user.schema';
import { InjectModel as injectUserModel } from '@nestjs/mongoose';

const ACCESS_SECONDS = 600;
const REFRESH_SECONDS = 60 * 60 * 24 * 14;

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(AuthSession.name)
    private readonly sessions: Model<AuthSession>,
    @injectUserModel(User.name) private readonly users: Model<User>,
    private readonly jwt: JwtService,
  ) {}

  private refreshHash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private accessSecret(): string {
    const value = process.env.JWT_ACCESS_SECRET;
    if (!value || Buffer.byteLength(value) < 32) {
      throw new Error('JWT_ACCESS_SECRET must contain at least 32 bytes.');
    }
    return value;
  }

  async login(username: string, password: string) {
    const user = await this.users
      .findOne({ username: username.trim() })
      .select('+passwordHash');
    const valid =
      user && user.status === UserStatus.Active
        ? await verify(user.passwordHash, password).catch(() => false)
        : false;
    if (!valid || !user)
      throw new UnauthorizedException('Invalid username or password.');

    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + REFRESH_SECONDS * 1000);
    await this.sessions.create({
      userId: user._id,
      tokenHash: this.refreshHash(refreshToken),
      expiresAt,
    });
    await this.users.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: new Date() } },
    );
    return {
      user: this.publicUser(user),
      accessToken: await this.issueAccess(user),
      refreshToken,
      refreshExpiresAt: expiresAt,
    };
  }

  private publicUser(user: {
    _id: Types.ObjectId;
    username: string;
    displayName: string;
    role: string;
  }) {
    return {
      id: user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    };
  }

  private async issueAccess(user: {
    _id: Types.ObjectId;
    role: string;
  }): Promise<string> {
    return this.jwt.signAsync(
      { sub: user._id.toString(), role: user.role },
      {
        secret: this.accessSecret(),
        algorithm: 'HS256',
        expiresIn: ACCESS_SECONDS,
        issuer: 'mars-online-judge',
        audience: 'mars-api',
      },
    );
  }

  async authenticateAccessFromSubject(subject: string) {
    if (!Types.ObjectId.isValid(subject)) throw new UnauthorizedException();
    const user = await this.users.findById(subject);
    if (!user || user.status !== UserStatus.Active)
      throw new UnauthorizedException();
    return user;
  }

  async authenticateAccess(token: string) {
    let payload: { sub?: string };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: this.accessSecret(),
        algorithms: ['HS256'],
        issuer: 'mars-online-judge',
        audience: 'mars-api',
      });
    } catch {
      throw new UnauthorizedException();
    }
    if (!payload.sub || !Types.ObjectId.isValid(payload.sub))
      throw new UnauthorizedException();
    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== UserStatus.Active)
      throw new UnauthorizedException();
    return user;
  }

  async rotate(refreshToken: string) {
    if (!refreshToken || refreshToken.length > 128)
      throw new UnauthorizedException();
    const oldHash = this.refreshHash(refreshToken);
    const oldSession = await this.sessions.findOne({
      tokenHash: oldHash,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    });
    if (!oldSession) throw new UnauthorizedException();
    const user = await this.users.findOne({
      _id: oldSession.userId,
      status: UserStatus.Active,
    });
    if (!user) {
      await this.sessions.updateOne(
        { _id: oldSession._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      );
      throw new UnauthorizedException();
    }

    const nextToken = randomBytes(32).toString('base64url');
    const nextExpires = new Date(Date.now() + REFRESH_SECONDS * 1000);
    const replacement = await this.sessions.create({
      userId: user._id,
      tokenHash: this.refreshHash(nextToken),
      expiresAt: nextExpires,
    });
    const consumed = await this.sessions.updateOne(
      {
        _id: oldSession._id,
        revokedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      },
      { $set: { revokedAt: new Date() } },
    );
    if (consumed.modifiedCount !== 1) {
      await this.sessions.deleteOne({ _id: replacement._id });
      throw new UnauthorizedException();
    }

    return {
      user: {
        id: user._id.toString(),
        username: user.username,
        displayName: user.displayName,
        role: user.role,
      },
      accessToken: await this.issueAccess(user),
      refreshToken: nextToken,
      refreshExpiresAt: nextExpires,
    };
  }

  async revokeAllSessions(userId: string): Promise<void> {
    if (!Types.ObjectId.isValid(userId)) return;
    await this.sessions.updateMany(
      { userId: new Types.ObjectId(userId), revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
  }

  async logout(refreshToken: string): Promise<void> {
    if (!refreshToken || refreshToken.length > 128) return;
    await this.sessions.updateOne(
      {
        tokenHash: this.refreshHash(refreshToken),
        revokedAt: { $exists: false },
      },
      { $set: { revokedAt: new Date() } },
    );
  }

  async getMe(userId: string) {
    const user = await this.users.findOne({
      _id: userId,
      status: UserStatus.Active,
    });
    if (!user) throw new UnauthorizedException();
    return this.publicUser(user);
  }
}
