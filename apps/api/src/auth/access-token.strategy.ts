import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthService } from './auth.service';

@Injectable()
export class AccessTokenStrategy extends PassportStrategy(
  Strategy,
  'access-token',
) {
  constructor(private readonly auth: AuthService) {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) {
      throw new Error('JWT_ACCESS_SECRET must contain at least 32 bytes.');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: secret,
      algorithms: ['HS256'],
      issuer: 'mars-online-judge',
      audience: 'mars-api',
    });
  }

  validate(payload: { sub?: string }): Promise<unknown> {
    if (!payload.sub) throw new Error('Invalid access token subject.');
    return this.auth.authenticateAccessFromSubject(payload.sub);
  }
}
