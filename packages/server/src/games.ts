import { randomInt, randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  createGame,
  type Game,
  type JoinReply,
  type QuestionSetError,
  type View,
} from '@party-quiz/game';

type OpenResult = { ok: true; tvKey: string } | { ok: false; errors: QuestionSetError[] };

/** A game with its screens: each secret key gives one screen its own view. */
type Table = { game: Game; screens: Map<string, () => View> };

/** Anyone can open a lobby, so their number is limited: it also keeps free room codes easy to find. */
const maxGames = 1000;

/** All games of this process. They live only in memory. */
@Injectable()
export class Games {
  private readonly byRoomCode = new Map<string, Table>();
  private readonly byScreenKey = new Map<string, Table>();
  /** Only the games that still wait for their host: a key works once. */
  private readonly byHostKey = new Map<string, Table>();

  open(questionSet: string): OpenResult {
    if (this.byRoomCode.size >= maxGames) throw new ServiceUnavailableException();

    const roomCode = this.freeRoomCode();
    const hostKey = randomUUID();
    const result = createGame(questionSet, { roomCode, hostKey });
    if (!result.ok) return result;

    const { game } = result;
    const table: Table = { game, screens: new Map() };
    this.byRoomCode.set(roomCode, table);
    this.byHostKey.set(hostKey, table);
    // The room code is on the TV for everyone, so the TV proves itself with a secret key.
    return { ok: true, tvKey: this.addScreen(table, game.tvView) };
  }

  joinHost(hostKey: string): JoinReply {
    const table = this.byHostKey.get(hostKey);
    if (!table) {
      return { ok: false, reason: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.' };
    }

    this.byHostKey.delete(hostKey);
    table.game.joinHost();
    return { ok: true, key: this.addScreen(table, table.game.hostView) };
  }

  joinPlayer(roomCode: string, name: string): JoinReply {
    const table = this.byRoomCode.get(roomCode);
    if (!table) {
      return { ok: false, reason: 'Гри з таким кодом немає. Перевірте код на телевізорі.' };
    }

    const result = table.game.joinPlayer(name);
    if (!result.ok) return result;
    return { ok: true, key: this.addScreen(table, result.player.view) };
  }

  /** What the screen with this key sees, or null when there is no such game any more. */
  viewFor(screenKey: string): View | null {
    return this.byScreenKey.get(screenKey)?.screens.get(screenKey)?.() ?? null;
  }

  /** The keys of all screens in the same game, this one included. */
  screensAround(screenKey: string): string[] {
    return [...(this.byScreenKey.get(screenKey)?.screens.keys() ?? [])];
  }

  private addScreen(table: Table, view: () => View): string {
    const key = randomUUID();
    table.screens.set(key, view);
    this.byScreenKey.set(key, table);
    return key;
  }

  /** Digits only: players type the code on a phone, whatever its keyboard language. */
  private freeRoomCode(): string {
    let code: string;
    do code = String(randomInt(10_000)).padStart(4, '0');
    while (this.byRoomCode.has(code));
    return code;
  }
}
