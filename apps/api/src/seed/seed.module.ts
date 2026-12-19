import * as os from 'node:os';
import { Module, type DynamicModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthSession, AuthSessionSchema } from '../auth/auth-session.schema';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AuthSession.name, schema: AuthSessionSchema },
    ]),
    UsersModule,
  ],
})
export class SeedModule {
  static forRoot(uri: string): DynamicModule {
    return {
      module: SeedModule,
      imports: [
        MongooseModule.forRoot(uri, {
          retryAttempts: 1,
          serverSelectionTimeoutMS: 5000,
          autoIndex: true,
          // The MongoDB driver cannot dynamically import node:os inside Jest.
          runtimeAdapters: { os },
        }),
      ],
    };
  }
}
