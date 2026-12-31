import type { Reply } from './messages.js';
import {
  parseQuestionSet,
  type QuestionSet,
  type QuestionSetError,
  type Round,
} from './questionSet.js';
import type { HostView, PlayerView, TvView } from './views.js';

export type Game = {
  tvView: () => TvView;
  hostView: () => HostView;
  joinHost: () => void;
  joinPlayer: (name: string) => JoinPlayerResult;
  /** Opens the first round. A game that has already started stays as it is. */
  start: () => Reply;
};

export type Player = { view: () => PlayerView };

/** The reason is for the player, so it is in Ukrainian. */
export type JoinPlayerResult = { ok: true; player: Player } | { ok: false; reason: string };

const maxNameLength = 20;
const minPlayers = 2;
const maxPlayers = 10;

/** Nobody can tell «Оля» from «оля» by ear, so letter case does not make a name different. */
const sameName = (a: string, b: string) =>
  a.localeCompare(b, 'uk', { sensitivity: 'accent' }) === 0;

/** What lets people into the game: the code is for players, the key only for the host. */
export type Access = { roomCode: string; hostKey: string };

export type CreateGameResult =
  | { ok: true; game: Game }
  | { ok: false; errors: QuestionSetError[] };

/** Opens a lobby for the question set written in the given text, unless the text has mistakes. */
export function createGame(source: string, access: Access): CreateGameResult {
  const result = parseQuestionSet(source);
  if (!result.ok) return result;
  return { ok: true, game: openLobby(result.questionSet, access) };
}

/** The game itself: its state, what each screen sees of it, and what people can do in it. */
function openLobby({ rounds }: QuestionSet, { roomCode, hostKey }: Access): Game {
  const players: string[] = [];
  let hostJoined = false;
  /** Missing until the host starts the game. */
  let round: Round | undefined;

  // What each screen sees

  function tvView(): TvView {
    if (round) return { screen: 'tv', phase: 'round', roundName: round.name };

    return {
      screen: 'tv',
      phase: 'lobby',
      invite: hostJoined ? { to: 'players', roomCode } : { to: 'host', hostKey },
      roundCount: rounds.length,
      questionCount: countQuestions(rounds),
      players: [...players],
    };
  }

  function hostView(): HostView {
    if (round) return { screen: 'host', phase: 'round', roundName: round.name };

    return {
      screen: 'host',
      phase: 'lobby',
      roomCode,
      players: [...players],
      startRefusal: startRefusal(),
    };
  }

  function playerView(name: string): PlayerView {
    if (round) return { screen: 'play', phase: 'round', name, roundName: round.name };

    return { screen: 'play', phase: 'lobby', name };
  }

  // What people can do

  function joinHost() {
    hostJoined = true;
  }

  function joinPlayer(input: string): JoinPlayerResult {
    const name = input.trim().replace(/\s+/g, ' ');
    const reason = joinRefusal(name);
    if (reason) return { ok: false, reason };

    players.push(name);
    return { ok: true, player: { view: () => playerView(name) } };
  }

  function start(): Reply {
    if (round) return { ok: true };
    const reason = startRefusal();
    if (reason) return { ok: false, reason };

    round = rounds[0];
    return { ok: true };
  }

  // Why it may be refused: a reason in Ukrainian, or null when it is allowed

  function joinRefusal(name: string): string | null {
    if (players.length >= maxPlayers) return 'Гра заповнена';
    if (!name) return 'Введіть імʼя';
    if (name.length > maxNameLength) return `Імʼя задовге: до ${maxNameLength} символів`;
    if (players.some((player) => sameName(player, name))) {
      return 'Це імʼя вже зайняте. Оберіть інше.';
    }
    return null;
  }

  function startRefusal(): string | null {
    if (players.length >= minPlayers) return null;
    return `Щоб почати, потрібно щонайменше ${minPlayers} гравці`;
  }

  return { tvView, hostView, joinHost, joinPlayer, start };
}

function countQuestions(rounds: Round[]): number {
  const categories = rounds.flatMap((round) => round.categories);
  return categories.flatMap((category) => category.questions).length;
}
