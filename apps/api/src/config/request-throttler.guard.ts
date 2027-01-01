import { ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from '../auth/auth.service';

// Signed-in users get their own quota, so a classroom behind one address does
// not share a single one. Only verified tokens count; anything else falls back
// to the client address.
@Injectable()
export class RequestThrottlerGuard extends ThrottlerGuard {
  @Inject(AuthService)
  private readonly auth!: AuthService;

  protected override async shouldSkip(
    context: ExecutionContext,
  ): Promise<boolean> {
    // Global guards also run for Socket.IO messages, which have no HTTP response.
    return context.getType() !== 'http';
  }

  protected override async getTracker(request: Request): Promise<string> {
    const token = /^Bearer (\S+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    const subject = token ? await this.auth.verifyAccessSubject(token) : null;
    return subject ? `user:${subject}` : `ip:${request.ip}`;
  }
}

export function loginTracker(request: Record<string, unknown>): string {
  const username = (request.body as { username?: unknown } | undefined)
    ?.username;
  const account =
    typeof username === 'string' ? username.trim().slice(0, 128) : '';
  return `login:${request.ip}:${account}`;
}
