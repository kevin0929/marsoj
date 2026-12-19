import { getModelToken } from '@nestjs/mongoose';
import type { INestApplicationContext } from '@nestjs/common';
import type { Model } from 'mongoose';
import { AuthSession } from '../auth/auth-session.schema';
import { hashPassword } from '../auth/password';
import {
  UsersRepository,
  type InitialAdminResult,
} from '../users/users.repository';

export function validateSeedPassword(password: string): true | string {
  if (
    !password.trim() ||
    [...password].length < 16 ||
    Buffer.byteLength(password, 'utf8') > 1024
  ) {
    return '請輸入至少 16 個字元且不超過 1024 位元組的密碼。';
  }

  return true;
}

export async function seedAdministrator(
  context: INestApplicationContext,
  {
    username,
    displayName,
    password,
  }: { username: string; displayName: string; password: string },
): Promise<InitialAdminResult> {
  if (
    !username.trim() ||
    !displayName.trim() ||
    validateSeedPassword(password) !== true
  ) {
    throw new Error('Invalid initial administrator credentials.');
  }

  const sessions = context.get<Model<AuthSession>>(
    getModelToken(AuthSession.name),
  );
  await sessions.init();

  const users = context.get(UsersRepository);
  if (await users.hasInitialAdministrator()) {
    return 'already-seeded';
  }

  return users.createInitialAdministrator({
    username,
    displayName,
    passwordHash: await hashPassword(password),
  });
}
