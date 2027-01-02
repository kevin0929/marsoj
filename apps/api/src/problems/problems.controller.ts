import {
  Body,
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Express } from 'express';
import type {} from 'multer';
import type { Response } from 'express';
import { Types } from 'mongoose';
import { InjectModel, IsObjectIdPipe } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog } from '../admin/audit-log.schema';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { User, UserRole } from '../users/user.schema';
import {
  CheckerType,
  ProblemDifficulty,
  ProblemStatus,
} from './problem.schema';
import { ProblemsService } from './problems.service';
import { AssetStorageService } from './asset-storage.service';
import {
  TestcaseStorageService,
  testcaseLimits,
} from './testcase-storage.service';

class SampleDto {
  @IsString()
  @MaxLength(100_000)
  declare input: string;
  @IsString()
  @MaxLength(100_000)
  declare output: string;
  @IsOptional()
  @IsString()
  @MaxLength(10_000)
  declare explanation?: string;
}

class ProblemDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  declare curriculumPriority?: number;
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  declare problemCode: string;
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  declare title: string;
  @IsString()
  @MaxLength(100_000)
  declare description: string;
  @IsString()
  @MaxLength(50_000)
  declare inputDescription: string;
  @IsString()
  @MaxLength(50_000)
  declare outputDescription: string;
  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  declare constraints?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SampleDto)
  declare samples?: SampleDto[];
  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  declare notes?: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  declare tags?: string[];
  @IsEnum(ProblemDifficulty)
  declare difficulty: ProblemDifficulty;
  @IsInt()
  @Min(1)
  @Max(60_000)
  declare timeLimitMs: number;
  @IsInt()
  @Min(1)
  @Max(2_097_152)
  declare memoryLimitKiB: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsString({ each: true })
  declare allowedLanguages?: string[];
  @IsOptional()
  @IsEnum(CheckerType)
  declare checkerType?: CheckerType;
}

class UpdateProblemDto extends PartialType(ProblemDto) {}

class StatusDto {
  @IsEnum(ProblemStatus)
  declare status: ProblemStatus;
}

class ListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  declare page?: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  declare pageSize?: number;
  @IsOptional()
  @IsString()
  @MaxLength(100)
  declare q?: string;
  @IsOptional()
  @IsString()
  @MaxLength(64)
  declare tag?: string;
  @IsOptional()
  @IsEnum(ProblemDifficulty)
  declare difficulty?: ProblemDifficulty;
}

@ApiTags('problems')
@Controller('problems')
@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
export class ProblemsController {
  constructor(private readonly problems: ProblemsService) {}

  @Get()
  list(@Query() query: ListQueryDto) {
    return this.problems.list({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      q: query.q,
      tag: query.tag,
      difficulty: query.difficulty,
    });
  }

  @Get(':id')
  getPublic(@Param('id') id: string) {
    return this.problems.getPublic(id);
  }
}

@ApiTags('admin-problems')
@Controller('admin/problems')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
@ApiBearerAuth()
export class AdminProblemsController {
  constructor(
    private readonly problems: ProblemsService,
    private readonly testcases: TestcaseStorageService,
    @InjectModel(AuditLog.name) private readonly audit: Model<AuditLog>,
  ) {}

  @Post()
  async create(
    @Body() body: ProblemDto,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.problems.create(body, user._id);
    await this.audit.create({
      actorId: user._id,
      action: 'problem.create',
      target: String(result._id),
    });
    return result;
  }

  @Get()
  listAdmin() {
    return this.problems.listAdmin();
  }

  @Get(':id/versions')
  versions(@Param('id', IsObjectIdPipe) id: string) {
    return this.problems.versionsFor(id);
  }

  @Get(':id')
  getAdmin(@Param('id', IsObjectIdPipe) id: string) {
    return this.problems.getAdmin(id);
  }

  @Patch(':id')
  async update(
    @Param('id', IsObjectIdPipe) id: string,
    @Body() body: UpdateProblemDto,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.problems.update(id, body);
    await this.audit.create({
      actorId: user._id,
      action: 'problem.update',
      target: id,
    });
    return result;
  }

  @Post(':id/publish')
  async publish(
    @Param('id', IsObjectIdPipe) id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.problems.publish(id);
    await this.audit.create({
      actorId: user._id,
      action: 'problem.publish',
      target: id,
    });
    return result;
  }

  @Patch(':id/status')
  async status(
    @Param('id', IsObjectIdPipe) id: string,
    @Body() body: StatusDto,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.problems.setStatus(id, body.status);
    await this.audit.create({
      actorId: user._id,
      action: 'problem.status',
      target: id,
      details: { status: body.status },
    });
    return result;
  }

  @Post(':id/testcases')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: testcaseLimits.archiveBytes, files: 1 },
    }),
  )
  async uploadTestcases(
    @Param('id', IsObjectIdPipe) id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('A ZIP file is required.');
    const result = await this.testcases.upload(id, file.buffer);
    await this.audit.create({
      actorId: user._id,
      action: 'problem.testcases.upload',
      target: id,
    });
    return result;
  }
}

@ApiTags('assets')
@Controller('assets')
@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
export class AssetsController {
  constructor(private readonly assets: AssetStorageService) {}

  @Get(':id')
  async get(
    @Param('id') id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const image = await this.assets.get(id);
    response.setHeader('Content-Type', image.contentType);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(image.body);
  }
}

@ApiTags('admin-assets')
@Controller('admin/assets')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
@ApiBearerAuth()
export class AdminAssetsController {
  constructor(private readonly assets: AssetStorageService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    }),
  )
  upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('必須選擇圖片檔案。');
    return this.assets.upload(file);
  }
}
