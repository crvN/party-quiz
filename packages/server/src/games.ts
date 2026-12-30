import { randomInt, randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createGame, type Game, type QuestionSetError } from '@party-quiz/game';

type OpenResult = { ok: true; tvKey: string } | { ok: false; errors: QuestionSetError[] };

/** Anyone can open a lobby, so their number is limited: it also keeps free room codes easy to find. */
const maxGames = 1000;

/** All games of this process. They live only in memory. */
@Injectable()
export class Games {
  private readonly byTvKey = new Map<string, Game>();
  private readonly roomCodes = new Set<string>();

  open(questionSet: string): OpenResult {
    if (this.byTvKey.size >= maxGames) throw new ServiceUnavailableException();

    const roomCode = this.freeRoomCode();
    const result = createGame(questionSet, roomCode);
    if (!result.ok) return result;

    // The room code is on the TV for everyone, so the TV proves itself with a secret key.
    const tvKey = randomUUID();
    this.byTvKey.set(tvKey, result.game);
    this.roomCodes.add(roomCode);
    return { ok: true, tvKey };
  }

  watchedBy(tvKey: string): Game | undefined {
    return this.byTvKey.get(tvKey);
  }

  /** Digits only: players type the code on a phone, whatever its keyboard language. */
  private freeRoomCode(): string {
    let code: string;
    do code = String(randomInt(10_000)).padStart(4, '0');
    while (this.roomCodes.has(code));
    return code;
  }
}
