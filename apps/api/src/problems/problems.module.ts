import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import {
  Problem,
  ProblemSchema,
  ProblemVersion,
  ProblemVersionSchema,
} from './problem.schema';
import {
  AdminProblemsController,
  ProblemsController,
} from './problems.controller';
import { ProblemsService } from './problems.service';
import { TestcaseStorageService } from './testcase-storage.service';
import { Asset, AssetSchema } from './asset.schema';
import { AssetStorageService } from './asset-storage.service';
import { AdminAssetsController, AssetsController } from './problems.controller';
import { AuditLog, AuditLogSchema } from '../admin/audit-log.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Problem.name, schema: ProblemSchema },
      { name: ProblemVersion.name, schema: ProblemVersionSchema },
      { name: Asset.name, schema: AssetSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
    AuthModule,
  ],
  controllers: [
    ProblemsController,
    AdminProblemsController,
    AssetsController,
    AdminAssetsController,
  ],
  providers: [ProblemsService, TestcaseStorageService, AssetStorageService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
