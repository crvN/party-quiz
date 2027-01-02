import { randomInt, randomUUID } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  createGame,
  type Game,
  type Player,
  type Reply,
  type QuestionSetError,
  type View,
} from '@party-quiz/game';

type OpenResult = { ok: true; tvKey: string } | { ok: false; errors: QuestionSetError[] };

/** One device in the game. Only the phone of a player has a player. */
type Screen = { view: () => View; player?: Player };

/** Each secret key belongs to one screen of the game. */
type GameWithScreens = { game: Game; screens: Map<string, Screen> };

/** Anyone can open a lobby, so their number is limited: it also keeps free room codes easy to find. */
const maxGames = 1000;

/** Phones make their keys themselves: 128 random bits in hex. */
const phoneKeyFormat = /^[0-9a-f]{32}$/;
const badPhoneKey = { ok: false, reason: 'Оновіть сторінку й спробуйте ще раз.' } as const;

/** All games of this process. They live only in memory. */
@Injectable()
export class Games {
  private readonly byRoomCode = new Map<string, GameWithScreens>();
  private readonly byScreenKey = new Map<string, GameWithScreens>();
  /** Only the games that still wait for their host: a key works once. */
  private readonly byHostKey = new Map<string, GameWithScreens>();

  /** The gateway sets it, to send new views after time alone has changed a game. */
  onTimeUp: (screenKey: string) => void = () => {};

  open(questionSet: string): OpenResult {
    if (this.byRoomCode.size >= maxGames) throw new ServiceUnavailableException();

    const roomCode = this.freeRoomCode();
    const hostKey = randomUUID();
    // The room code is on the TV for everyone, so the TV proves itself with a secret key.
    const tvKey = randomUUID();
    const onTimeUp = () => this.onTimeUp(tvKey);
    const result = createGame(questionSet, { roomCode, hostKey }, { onTimeUp });
    if (!result.ok) return result;

    const { game } = result;
    const opened: GameWithScreens = { game, screens: new Map() };
    this.byRoomCode.set(roomCode, opened);
    this.byHostKey.set(hostKey, opened);
    this.addScreen(opened, tvKey, { view: game.tvView });
    return { ok: true, tvKey };
  }

  /** A phone that is already in the game has only missed the answer, so it gets it again. */
  joinHost(hostKey: string, phoneKey: string): Reply {
    if (this.byScreenKey.has(phoneKey)) return { ok: true };
    if (!phoneKeyFormat.test(phoneKey)) return badPhoneKey;

    const joined = this.byHostKey.get(hostKey);
    if (!joined) {
      return { ok: false, reason: 'Це посилання не діє. Відскануйте QR-код хоста на телевізорі.' };
    }

    this.byHostKey.delete(hostKey);
    joined.game.joinHost();
    this.addScreen(joined, phoneKey, { view: joined.game.hostView });
    return { ok: true };
  }

  /** Repeating the request is safe, as with the host. */
  joinPlayer(roomCode: string, name: string, phoneKey: string): Reply {
    if (this.byScreenKey.has(phoneKey)) return { ok: true };
    if (!phoneKeyFormat.test(phoneKey)) return badPhoneKey;

    const joined = this.byRoomCode.get(roomCode);
    if (!joined) {
      return { ok: false, reason: 'Гри з таким кодом немає. Перевірте код на телевізорі.' };
    }

    const result = joined.game.joinPlayer(name);
    if (!result.ok) return result;
    const { player } = result;
    this.addScreen(joined, phoneKey, { view: player.view, player });
    return { ok: true };
  }

  /** Lets only the host of the game do this in it. */
  asHost(screenKey: string, act: (game: Game) => Reply): Reply {
    const watched = this.byScreenKey.get(screenKey);
    if (watched?.screens.get(screenKey)?.view().screen !== 'host') {
      return { ok: false, reason: 'Керувати грою може лише хост' };
    }
    return act(watched.game);
  }

  /** Lets the player of this phone do something in their game. */
  asPlayer(screenKey: string, act: (player: Player) => Reply): Reply {
    const player = this.byScreenKey.get(screenKey)?.screens.get(screenKey)?.player;
    if (!player) return { ok: false, reason: 'Відповідати можуть лише гравці' };
    return act(player);
  }

  /** What the screen with this key sees, or null when there is no such game any more. */
  viewFor(screenKey: string): View | null {
    return this.byScreenKey.get(screenKey)?.screens.get(screenKey)?.view() ?? null;
  }

  /** The keys of all screens in the same game, this one included. */
  screensAround(screenKey: string): string[] {
    return [...(this.byScreenKey.get(screenKey)?.screens.keys() ?? [])];
  }

  private addScreen(game: GameWithScreens, key: string, screen: Screen) {
    game.screens.set(key, screen);
    this.byScreenKey.set(key, game);
  }

  /** Digits only: players type the code on a phone, whatever its keyboard language. */
  private freeRoomCode(): string {
    let code: string;
    do code = String(randomInt(10_000)).padStart(4, '0');
    while (this.byRoomCode.has(code));
    return code;
  }
}
