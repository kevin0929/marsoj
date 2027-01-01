import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import Redis from 'ioredis';
import type { Server, Socket } from 'socket.io';
import type { SubmissionUpdatedEvent } from '@marsoj/shared-types';
import { AuthService } from '../auth/auth.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Contest, ContestParticipant } from '../contests/contest.schema';
import { getRedisConnectionOptions } from './redis-connection';
import { getWebOrigins } from '../config/web-origins';

@WebSocketGateway({
  cors: {
    origin: getWebOrigins(),
    credentials: true,
  },
})
@Injectable()
export class SubmissionEventsGateway
  implements OnGatewayConnection, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  private server?: Server;

  private readonly subscriber = new Redis(getRedisConnectionOptions());

  constructor(
    private readonly auth: AuthService,
    @InjectModel(Contest.name) private readonly contests: Model<Contest>,
    @InjectModel(ContestParticipant.name)
    private readonly participants: Model<ContestParticipant>,
  ) {}

  async onModuleInit() {
    await this.subscriber.subscribe('mars:submission.updated');
    this.subscriber.on('message', (_channel, message) => {
      if (!this.server) return;
      try {
        const event = JSON.parse(message) as SubmissionUpdatedEvent;
        this.server
          .to(`user:${event.userId}`)
          .emit('submission.updated', event);
        this.server.to('admins').emit('submission.updated', event);
        if (event.contestId)
          this.server
            .to(`contest:${event.contestId}`)
            .emit('contest.standings.updated', {
              contestId: event.contestId,
              updatedAt: event.updatedAt,
            });
      } catch {
        // Ignore malformed internal pub/sub messages.
      }
    });
  }

  async handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string') {
      client.disconnect(true);
      return;
    }
    try {
      const user = await this.auth.authenticateAccess(token);
      const userId = user._id.toString();
      await client.join(`user:${userId}`);
      if (user.role === 'admin') await client.join('admins');
      client.data.userId = userId;
    } catch {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('contest.subscribe')
  async subscribeContest(client: Socket, payload: { contestCode?: string }) {
    if (!client.data.userId || typeof payload?.contestCode !== 'string') return;
    const contest = await this.contests
      .findOne({ contestCode: payload.contestCode.toUpperCase() })
      .select('_id status')
      .lean();
    if (
      !contest ||
      contest.status === 'draft' ||
      contest.status === 'cancelled'
    )
      return;
    const participant = await this.participants.exists({
      contestId: contest._id,
      userId: new Types.ObjectId(client.data.userId as string),
    });
    if (participant) await client.join(`contest:${contest._id}`);
  }

  async onModuleDestroy() {
    await this.subscriber.quit();
  }
}
