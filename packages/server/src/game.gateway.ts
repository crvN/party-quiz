import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Game, Reply, View } from '@party-quiz/game';
import type { Server, Socket } from 'socket.io';
import { Games } from './games.js';

/** Client messages are untrusted: anything but text becomes an empty text, which fits no game. */
const text = (value: unknown) => (typeof value === 'string' ? value : '');
/** In the same way, anything but a number becomes a number that fits no question. */
const number = (value: unknown) => (typeof value === 'number' ? value : NaN);

@WebSocketGateway()
export class GameGateway {
  @WebSocketServer() private readonly server!: Server;

  constructor(@Inject(Games) private readonly games: Games) {
    games.onTimeUp = (screenKey) => this.sendViews(screenKey);
  }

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
  joinHost(@MessageBody() body: unknown): Reply {
    const { hostKey, key } = Object(body) as Record<string, unknown>;
    return this.announce(text(key), this.games.joinHost(text(hostKey), text(key)));
  }

  @SubscribeMessage('join-player')
  joinPlayer(@MessageBody() body: unknown): Reply {
    const { roomCode, name, key } = Object(body) as Record<string, unknown>;
    return this.announce(text(key), this.games.joinPlayer(text(roomCode), text(name), text(key)));
  }

  @SubscribeMessage('start-game')
  startGame(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game) => game.start());
  }

  @SubscribeMessage('start-round')
  startRound(@MessageBody() body: unknown): Reply {
    return this.actOnRound(body, (game, roundNumber) => game.startRound(roundNumber));
  }

  @SubscribeMessage('end-round')
  endRound(@MessageBody() body: unknown): Reply {
    return this.actOnRound(body, (game, roundNumber) => game.endRound(roundNumber));
  }

  @SubscribeMessage('open-question')
  openQuestion(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId) => game.openQuestion(questionId));
  }

  @SubscribeMessage('return-question')
  returnQuestion(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId) => game.returnQuestion(questionId));
  }

  @SubscribeMessage('close-question')
  closeQuestion(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId) => game.closeQuestion(questionId));
  }

  @SubscribeMessage('show-board')
  showBoard(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId) => game.showBoard(questionId));
  }

  @SubscribeMessage('mark-correct')
  markCorrect(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId, attemptId) =>
      game.markCorrect(questionId, attemptId),
    );
  }

  @SubscribeMessage('mark-wrong')
  markWrong(@MessageBody() body: unknown): Reply {
    return this.actAsHost(body, (game, questionId, attemptId) =>
      game.markWrong(questionId, attemptId),
    );
  }

  @SubscribeMessage('press')
  press(@MessageBody() body: unknown): Reply {
    const { key, questionId } = Object(body) as Record<string, unknown>;
    const reply = this.games.asPlayer(text(key), (player) => player.press(number(questionId)));
    return this.announce(text(key), reply);
  }

  private actOnRound(body: unknown, act: (game: Game, roundNumber: number) => Reply): Reply {
    const { roundNumber } = Object(body) as Record<string, unknown>;
    return this.actAsHost(body, (game) => act(game, number(roundNumber)));
  }

  private actAsHost(
    body: unknown,
    act: (game: Game, questionId: number, attemptId: number) => Reply,
  ): Reply {
    const { key, questionId, attemptId } = Object(body) as Record<string, unknown>;
    const reply = this.games.asHost(text(key), (game) =>
      act(game, number(questionId), number(attemptId)),
    );
    return this.announce(text(key), reply);
  }

  /** Shows the change on every screen of that game, unless the request was refused. */
  private announce(screenKey: string, reply: Reply): Reply {
    if (reply.ok) this.sendViews(screenKey);
    return reply;
  }

  /** Shows every screen of the game with this one what it may see now. */
  private sendViews(screenKey: string) {
    for (const key of this.games.screensAround(screenKey)) {
      this.server.to(key).emit('view', this.games.viewFor(key));
    }
  }
}
