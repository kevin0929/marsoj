import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
} from 'class-validator';
import { Types } from 'mongoose';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '../users/user.schema';
import { UserRole } from '../users/user.schema';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { LanguageKey } from '../languages/language.schema';
import { SubmissionsService } from './submissions.service';
import { SubmissionStatusValues } from './submission.schema';

class CreateSubmissionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  declare problemCode: string;
  @IsEnum(LanguageKey)
  declare language: LanguageKey;
  @IsString()
  @MinLength(1)
  @MaxLength(65_536)
  declare sourceCode: string;
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  declare contestCode?: string;
}

class HistoryQueryDto {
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
  @IsEnum(SubmissionStatusValues)
  declare status?: (typeof SubmissionStatusValues)[keyof typeof SubmissionStatusValues];

  @IsOptional()
  @IsEnum(LanguageKey)
  declare language?: LanguageKey;

  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/)
  declare problemCode?: string;
}

@ApiTags('submissions')
@Controller('submissions')
@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
export class SubmissionsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  submit(
    @CurrentUser() user: User & { _id: Types.ObjectId },
    @Body() body: CreateSubmissionDto,
  ) {
    return this.submissions.submit(user._id, body);
  }

  @Get()
  history(
    @CurrentUser() user: User & { _id: Types.ObjectId },
    @Query() query: HistoryQueryDto,
  ) {
    return this.submissions.list(user._id, {
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      status: query.status,
      language: query.language,
      problemCode: query.problemCode,
    });
  }

  @Get(':id')
  detail(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.submissions.getOwnedSubmission(id, user._id);
  }
}

@ApiTags('admin-submissions')
@ApiBearerAuth()
@Controller('admin/submissions')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
export class AdminSubmissionsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Get()
  history(@Query() query: HistoryQueryDto) {
    return this.submissions.listAll({
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      status: query.status,
      language: query.language,
      problemCode: query.problemCode,
    });
  }

  @Post(':id/rejudge')
  @HttpCode(HttpStatus.ACCEPTED)
  rejudge(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.submissions.rejudge(id, user._id);
  }
}

@ApiTags('runs')
@Controller('runs')
@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
export class CodeRunsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Get(':id')
  detail(
    @Param('id') id: string,
    @CurrentUser() user: User & { _id: Types.ObjectId },
  ) {
    return this.submissions.getOwnedRun(id, user._id);
  }
}

@ApiTags('problem-statistics')
@Controller('problems')
export class ProblemStatisticsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Get(':problemCode/stats')
  stats(@Param('problemCode') problemCode: string) {
    return this.submissions.stats(problemCode);
  }
}
