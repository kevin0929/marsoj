import 'reflect-metadata';
import input from '@inquirer/input';
import password from '@inquirer/password';
import { NestFactory } from '@nestjs/core';
import { getMongoUri } from '../config/mongodb';
import { seedAdministrator, validateSeedPassword } from './seed-admin';
import { SeedModule } from './seed.module';

async function run() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error('請在互動式終端機執行 pnpm seed:admin。');
    process.exitCode = 1;
    return;
  }

  let uri: string;
  try {
    uri = getMongoUri();
  } catch {
    console.error('請在 .env 設定包含資料庫名稱的 MONGODB_URI。');
    process.exitCode = 1;
    return;
  }

  const username = await input({
    message: '管理員帳號',
    required: true,
    validate: (value) => Boolean(value.trim()) || '請輸入管理員帳號。',
  });
  const displayName = await input({
    message: '顯示名稱',
    required: true,
    validate: (value) => Boolean(value.trim()) || '請輸入顯示名稱。',
  });
  const secret = await password({
    message: '管理員密碼',
    validate: validateSeedPassword,
  });
  await password({
    message: '確認密碼',
    validate: (value) => value === secret || '兩次輸入的密碼須相同。',
  });

  const context = await NestFactory.createApplicationContext(
    SeedModule.forRoot(uri),
    {
      logger: false,
      abortOnError: false,
    },
  );

  try {
    const result = await seedAdministrator(context, {
      username,
      displayName,
      password: secret,
    });
    if (result === 'username-taken') {
      console.error('這個帳號已存在，請使用其他帳號建立初始管理員。');
      process.exitCode = 1;
      return;
    }

    console.log(
      result === 'created'
        ? '已建立初始管理員。'
        : '系統已完成初始管理員設定。',
    );
  } finally {
    await context.close();
  }
}

void run().catch((error: unknown) => {
  if (error instanceof Error && error.name === 'ExitPromptError') {
    process.exitCode = 130;
    return;
  }

  console.error(
    '無法完成初始管理員設定。請檢查 MongoDB 連線、資料庫權限和索引。',
  );
  process.exitCode = 1;
});
