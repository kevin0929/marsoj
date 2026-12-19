import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { getMongoUri } from './config/mongodb';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health/health.controller';
import { ProblemsModule } from './problems/problems.module';
import { LanguagesModule } from './languages/languages.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { ContestsModule } from './contests/contests.module';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: async () => ({
        uri: getMongoUri(),
        retryAttempts: 1,
        serverSelectionTimeoutMS: 5000,
        autoIndex: process.env.NODE_ENV !== 'production',
        runtimeAdapters: { os: await import('node:os') },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    AuthModule,
    ProblemsModule,
    LanguagesModule,
    SubmissionsModule,
    ContestsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
