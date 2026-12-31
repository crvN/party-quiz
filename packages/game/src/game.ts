import type { Reply } from './messages.js';
import { parseQuestionSet, type QuestionSetError, type Round } from './questionSet.js';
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
export function createGame(source: string, { roomCode, hostKey }: Access): CreateGameResult {
  const result = parseQuestionSet(source);
  if (!result.ok) return result;

  const { rounds } = result.questionSet;
  const categories = rounds.flatMap((round) => round.categories);
  const players: string[] = [];
  let hostJoined = false;
  /** Missing until the host starts the game. */
  let round: Round | undefined;

  const startRefusal = () =>
    players.length < minPlayers ? `Щоб почати, потрібно щонайменше ${minPlayers} гравці` : null;

  return {
    ok: true,
    game: {
      tvView: () =>
        round
          ? { screen: 'tv', phase: 'round', roundName: round.name }
          : {
              screen: 'tv',
              phase: 'lobby',
              invite: hostJoined ? { to: 'players', roomCode } : { to: 'host', hostKey },
              roundCount: rounds.length,
              questionCount: categories.flatMap((category) => category.questions).length,
              players: [...players],
            },
      hostView: () =>
        round
          ? { screen: 'host', phase: 'round', roundName: round.name }
          : {
              screen: 'host',
              phase: 'lobby',
              roomCode,
              players: [...players],
              startRefusal: startRefusal(),
            },
      joinHost: () => {
        hostJoined = true;
      },
      joinPlayer: (input) => {
        if (players.length >= maxPlayers) return { ok: false, reason: 'Гра заповнена' };

        const name = input.trim().replace(/\s+/g, ' ');
        if (!name) return { ok: false, reason: 'Введіть імʼя' };
        if (name.length > maxNameLength) {
          return { ok: false, reason: `Імʼя задовге: до ${maxNameLength} символів` };
        }
        if (players.some((player) => sameName(player, name))) {
          return { ok: false, reason: 'Це імʼя вже зайняте. Оберіть інше.' };
        }

        players.push(name);
        return {
          ok: true,
          player: {
            view: () =>
              round
                ? { screen: 'play', phase: 'round', name, roundName: round.name }
                : { screen: 'play', phase: 'lobby', name },
          },
        };
      },
      start: () => {
        if (round) return { ok: true };
        const reason = startRefusal();
        if (reason) return { ok: false, reason };

        round = rounds[0];
        return { ok: true };
      },
    },
  };
}
