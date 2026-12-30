import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { JoinReply, View } from '@party-quiz/game';
import type { Server, Socket } from 'socket.io';
import { Games } from './games.js';

/** Client messages are untrusted: anything but text becomes an empty text, which fits no game. */
const text = (value: unknown) => (typeof value === 'string' ? value : '');

@WebSocketGateway()
export class GameGateway {
  @WebSocketServer() private readonly server!: Server;

  constructor(@Inject(Games) private readonly games: Games) {}

  /** Answers a screen with its view now and after every change, or with null if its game is gone. */
  @SubscribeMessage('watch')
  async watch(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<{ event: 'view'; data: View | null }> {
    const key = text(body);
    // Only a key of a real screen may name a Socket.IO room.
    if (this.games.viewFor(key)) await socket.join(key);
    return { event: 'view', data: this.games.viewFor(key) };
  }

  @SubscribeMessage('join-host')
  joinHost(@MessageBody() hostKey: unknown): JoinReply {
    return this.announce(this.games.joinHost(text(hostKey)));
  }

  @SubscribeMessage('join-player')
  joinPlayer(@MessageBody() body: unknown): JoinReply {
    const { roomCode, name } = Object(body) as Record<string, unknown>;
    return this.announce(this.games.joinPlayer(text(roomCode), text(name)));
  }

  /** Shows a successful joining on every screen of that game. */
  private announce(reply: JoinReply): JoinReply {
    if (reply.ok) this.sendViews(reply.key);
    return reply;
  }

  private sendViews(screenKey: string) {
    for (const key of this.games.screensAround(screenKey)) {
      this.server.to(key).emit('view', this.games.viewFor(key));
    }
  }
}
