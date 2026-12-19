import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../users/user.schema';
import { LanguageKey } from './language.schema';
import { LanguagesService } from './languages.service';

class UpdateLanguageDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  declare displayName?: string;
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000)
  declare judge0Id?: number;
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  declare version?: string;
  @IsOptional()
  @IsBoolean()
  declare enabled?: boolean;
}

@ApiTags('languages')
@Controller('languages')
export class LanguagesController {
  constructor(private readonly languages: LanguagesService) {}

  @Get()
  list() {
    return this.languages.listEnabled();
  }
}

@ApiTags('admin-languages')
@Controller('admin/languages')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(UserRole.Admin)
@ApiBearerAuth()
export class AdminLanguagesController {
  constructor(private readonly languages: LanguagesService) {}

  @Get()
  list() {
    return this.languages.listAdmin();
  }

  @Patch(':key')
  update(@Param('key') key: LanguageKey, @Body() body: UpdateLanguageDto) {
    if (!Object.values(LanguageKey).includes(key)) {
      throw new BadRequestException('Unsupported language key.');
    }
    return this.languages.update(key, body);
  }
}
