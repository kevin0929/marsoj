import {
  Body,
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Matches,
  IsEmail,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Model, Types } from 'mongoose';
import { AuthService } from '../auth/auth.service';
import { hashPassword } from '../auth/password';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { User, UserRole, UserStatus } from '../users/user.schema';
import { parseUserCsv } from './csv-users';
import { AuditLog } from './audit-log.schema';
import { CurrentUser } from '../auth/current-user.decorator';

class AccountStatusDto {
  @IsEnum(UserStatus)
  declare status: UserStatus;
}

class ResetPasswordDto {
  @IsString()
  @MinLength(16)
  @MaxLength(1024)
  declare password: string;
}

class CreateUserDto {
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/)
  declare username: string;
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  declare displayName: string;
  @IsString()
  @MinLength(16)
  @MaxLength(1024)
  declare password: string;
  @IsOptional()
  @IsEmail()
  declare email?: string;
  @IsOptional()
  @IsString()
  @MaxLength(100)
  declare group?: string;
}

class UserCsvDto {
  @IsString()
  @MaxLength(1_048_576)
  declare csv: string;
}

class UserListQueryDto {
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  declare page?: number;
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  declare pageSize?: number;
}

@ApiTags('admin/users')
@ApiBearerAuth()
@Controller('admin/users')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
export class AdminUsersController {
  constructor(
    @InjectModel(User.name) private readonly users: Model<User>,
    @InjectModel(AuditLog.name) private readonly audit: Model<AuditLog>,
    private readonly auth: AuthService,
  ) {}

  @Get()
  async list(@Query() query: UserListQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const [items, total] = await Promise.all([
      this.users
        .find()
        .select(
          'username displayName email group role status createdAt lastLoginAt',
        )
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      this.users.countDocuments(),
    ]);
    return { items, total, page, pageSize };
  }

  @Post()
  async create(
    @Body() body: CreateUserDto,
    @CurrentUser() actor: User & { _id: Types.ObjectId },
  ) {
    try {
      const user = await this.users.create({
        username: body.username,
        displayName: body.displayName,
        passwordHash: await hashPassword(body.password),
        email: body.email,
        group: body.group,
        role: UserRole.User,
        status: UserStatus.Active,
      });
      await this.audit.create({
        actorId: actor._id,
        action: 'user.create',
        target: String(user._id),
        details: { username: user.username },
      });
      return { id: String(user._id), username: user.username };
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new ConflictException('帳號已存在。');
      throw error;
    }
  }

  private async validateCsv(csv: string) {
    const rows = parseUserCsv(csv);
    const existing = await this.users
      .find({ username: { $in: rows.map((row) => row.username) } })
      .select('username')
      .lean();
    if (existing.length)
      throw new ConflictException(
        `帳號已存在：${existing.map((user) => user.username).join('、')}`,
      );
    return rows;
  }

  @Post('import/preview')
  async previewImport(@Body() body: UserCsvDto) {
    const rows = await this.validateCsv(body.csv);
    return {
      total: rows.length,
      items: rows.map(({ username, displayName, group }) => ({
        username,
        displayName,
        group,
      })),
    };
  }

  @Post('import')
  async importUsers(
    @Body() body: UserCsvDto,
    @CurrentUser() actor: User & { _id: Types.ObjectId },
  ) {
    const rows = await this.validateCsv(body.csv);
    const documents = [];
    for (const row of rows) {
      documents.push({
        username: row.username,
        displayName: row.displayName,
        passwordHash: await hashPassword(row.password),
        group: row.group,
        role: UserRole.User,
        status: UserStatus.Active,
      });
    }
    try {
      const result = await this.users.insertMany(documents, { ordered: true });
      await this.audit.create({
        actorId: actor._id,
        action: 'user.import',
        target: 'users',
        details: { count: result.length },
      });
      return { imported: result.length };
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new ConflictException(
          '匯入時出現重複帳號；部分帳號可能已建立，請先檢查帳號列表。',
        );
      throw new BadRequestException(
        '匯入中斷；部分帳號可能已建立，請先檢查帳號列表。',
      );
    }
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: AccountStatusDto,
    @CurrentUser() actor: User & { _id: Types.ObjectId },
  ) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException();
    const user = await this.users.findByIdAndUpdate(
      id,
      { $set: { status: body.status } },
      { new: true },
    );
    if (!user) throw new NotFoundException();
    if (body.status === UserStatus.Disabled)
      await this.auth.revokeAllSessions(id);
    await this.audit.create({
      actorId: actor._id,
      action: 'user.status',
      target: id,
      details: { status: body.status },
    });
    return { id, status: user.status };
  }

  @Patch(':id/password')
  async resetPassword(
    @Param('id') id: string,
    @Body() body: ResetPasswordDto,
    @CurrentUser() actor: User & { _id: Types.ObjectId },
  ) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException();
    const result = await this.users.updateOne(
      { _id: id },
      { $set: { passwordHash: await hashPassword(body.password) } },
    );
    if (result.matchedCount !== 1) throw new NotFoundException();
    await this.auth.revokeAllSessions(id);
    await this.audit.create({
      actorId: actor._id,
      action: 'user.reset_password',
      target: id,
      details: {},
    });
    return { id, sessionsRevoked: true };
  }
}
