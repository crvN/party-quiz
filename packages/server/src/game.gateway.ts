import { Inject } from '@nestjs/common';
import { MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import type { TvView } from '@party-quiz/game';
import { Games } from './games.js';

@WebSocketGateway()
export class GameGateway {
  constructor(@Inject(Games) private readonly games: Games) {}

  /** Answers a TV with its view, or with null when there is no such game any more. */
  @SubscribeMessage('watch')
  watch(@MessageBody() tvKey: unknown): { event: 'view'; data: TvView | null } {
    const game = typeof tvKey === 'string' ? this.games.watchedBy(tvKey) : undefined;
    return { event: 'view', data: game?.tvView() ?? null };
  }
}
