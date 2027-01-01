import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Types } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog } from '../admin/audit-log.schema';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { User, UserRole } from '../users/user.schema';
import { LanguageKey } from '../languages/language.schema';
import { ContestVisibility } from './contest.schema';
import { ContestsService } from './contests.service';

class ListContestsQueryDto {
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
}

class CreateContestDto {
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  declare contestCode: string;

  @IsString()
  @MinLength(1)
  @MaxLength(160)
  declare title: string;

  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  declare description?: string;

  @Type(() => Date)
  @IsDate()
  declare startAt: Date;

  @Type(() => Date)
  @IsDate()
  declare endAt: Date;

  @IsOptional()
  @IsEnum(ContestVisibility)
  declare visibility?: ContestVisibility;

  @IsArray()
  @ArrayMaxSize(26)
  @ArrayUnique()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/, { each: true })
  declare problemCodes: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsEnum(LanguageKey, { each: true })
  declare allowedLanguages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(50_000)
  declare rules?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  declare penaltyMinutes?: number;
}

class UpdateContestDto extends PartialType(
  OmitType(CreateContestDto, ['contestCode'] as const),
) {}

@ApiTags('contests')
@Controller('contests')
export class ContestsController {
  constructor(private readonly contests: ContestsService) {}

  @Get()
  list(@Query() query: ListContestsQueryDto) {
    return this.contests.listPublic(query.page ?? 1, query.pageSize ?? 20);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.contests.getPublic(id);
  }

  @Get(':id/standings')
  standings(@Param('id') id: string) {
    return this.contests.standings(id);
  }

  @Get(':id/problems')
  @ApiBearerAuth()
  @UseGuards(AccessTokenGuard)
  problems(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.contests.problemsForParticipant(id, user._id);
  }

  @Get(':id/participation')
  @ApiBearerAuth()
  @UseGuards(AccessTokenGuard)
  participation(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.contests.participation(id, user._id);
  }

  @Post(':id/join')
  @ApiBearerAuth()
  @UseGuards(AccessTokenGuard)
  join(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.contests.joinPublic(id, user._id);
  }
}

@ApiTags('admin-contests')
@ApiBearerAuth()
@Controller('admin/contests')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
export class AdminContestsController {
  constructor(
    private readonly contests: ContestsService,
    @InjectModel(AuditLog.name) private readonly audit: Model<AuditLog>,
  ) {}

  @Get()
  list(@Query() query: ListContestsQueryDto) {
    return this.contests.listAdmin(query.page ?? 1, query.pageSize ?? 20);
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.contests.getAdmin(id);
  }

  @Post()
  async create(
    @CurrentUser() user: User & { _id: Types.ObjectId },
    @Body() body: CreateContestDto,
  ) {
    const result = await this.contests.create(user._id, body);
    await this.audit.create({
      actorId: user._id,
      action: 'contest.create',
      target: result.id,
    });
    return result;
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
    @Body() body: UpdateContestDto,
  ) {
    const result = await this.contests.update(id, body);
    await this.audit.create({
      actorId: user._id,
      action: 'contest.update',
      target: id,
    });
    return result;
  }

  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.contests.cancel(id);
    await this.audit.create({
      actorId: user._id,
      action: 'contest.cancel',
      target: id,
    });
    return result;
  }

  @Post(':id/publish')
  async publish(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    const result = await this.contests.publish(id);
    await this.audit.create({
      actorId: user._id,
      action: 'contest.publish',
      target: id,
    });
    return result;
  }
}
