import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { CurrentUser } from './current-user.decorator';
import { AccessTokenGuard } from './access-token.guard';
import { AuthService } from './auth.service';
import { getWebOrigins } from '../config/web-origins';
import { loginTracker } from '../config/request-throttler.guard';
import { User } from '../users/user.schema';

class LoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  declare username: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1024)
  declare password: string;
}

const COOKIE_NAME = 'mars_refresh';
const COOKIE_PATH = '/api/v1/auth';

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    // Browsers drop secure cookies on a plain http:// site.
    secure: getWebOrigins().every((origin) => origin.startsWith('https://')),
    sameSite: 'strict' as const,
    path: COOKIE_PATH,
    maxAge,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Throttle({
    default: { limit: 10, ttl: 60_000, getTracker: loginTracker },
  })
  @HttpCode(200)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(body.username, body.password);
    response.cookie(
      COOKIE_NAME,
      result.refreshToken,
      cookieOptions(result.refreshExpiresAt.getTime() - Date.now()),
    );
    return {
      user: result.user,
      accessToken: result.accessToken,
      expiresIn: 600,
    };
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = request.cookies?.[COOKIE_NAME];
    if (typeof token !== 'string') throw new UnauthorizedException();

    const result = await this.auth.rotate(token);
    response.cookie(
      COOKIE_NAME,
      result.refreshToken,
      cookieOptions(result.refreshExpiresAt.getTime() - Date.now()),
    );
    return {
      user: result.user,
      accessToken: result.accessToken,
      expiresIn: 600,
    };
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const token = request.cookies?.[COOKIE_NAME];
    if (typeof token === 'string') await this.auth.logout(token);
    response.clearCookie(COOKIE_NAME, {
      ...cookieOptions(0),
      maxAge: undefined,
    });
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  async me(@CurrentUser() user: User & { _id: Types.ObjectId }) {
    return this.auth.getMe(user._id.toString());
  }
}
