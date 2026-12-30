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
    // One connection shows one screen, so it leaves the room of the previous one.
    for (const room of socket.rooms) if (room !== socket.id) await socket.leave(room);
    // Only a key of a real screen may name a Socket.IO room.
    if (this.games.viewFor(key)) await socket.join(key);
    return { event: 'view', data: this.games.viewFor(key) };
  }

  @SubscribeMessage('join-host')
  joinHost(@MessageBody() body: unknown): JoinReply {
    const { hostKey, key } = Object(body) as Record<string, unknown>;
    return this.announce(text(key), this.games.joinHost(text(hostKey), text(key)));
  }

  @SubscribeMessage('join-player')
  joinPlayer(@MessageBody() body: unknown): JoinReply {
    const { roomCode, name, key } = Object(body) as Record<string, unknown>;
    return this.announce(text(key), this.games.joinPlayer(text(roomCode), text(name), text(key)));
  }

  /** Shows a successful joining on every screen of that game. */
  private announce(phoneKey: string, reply: JoinReply): JoinReply {
    if (reply.ok) this.sendViews(phoneKey);
    return reply;
  }

  private sendViews(screenKey: string) {
    for (const key of this.games.screensAround(screenKey)) {
      this.server.to(key).emit('view', this.games.viewFor(key));
    }
  }
}
