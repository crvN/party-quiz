import { parseQuestionSet, type QuestionSetError } from './questionSet.js';
import type { HostView, PlayerView, TvView } from './views.js';

export type Game = {
  tvView: () => TvView;
  hostView: () => HostView;
  joinHost: () => void;
  joinPlayer: (name: string) => JoinPlayerResult;
};

export type Player = { view: () => PlayerView };

/** The reason is for the player, so it is in Ukrainian. */
export type JoinPlayerResult = { ok: true; player: Player } | { ok: false; reason: string };

const maxNameLength = 20;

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

  return {
    ok: true,
    game: {
      tvView: () => ({
        screen: 'tv',
        phase: 'lobby',
        invite: hostJoined ? { to: 'players', roomCode } : { to: 'host', hostKey },
        roundCount: rounds.length,
        questionCount: categories.flatMap((category) => category.questions).length,
        players: [...players],
      }),
      hostView: () => ({ screen: 'host', phase: 'lobby', roomCode, players: [...players] }),
      joinHost: () => {
        hostJoined = true;
      },
      joinPlayer: (input) => {
        const name = input.trim().replace(/\s+/g, ' ');
        if (!name) return { ok: false, reason: 'Введіть імʼя' };
        if (name.length > maxNameLength) {
          return { ok: false, reason: `Імʼя задовге: до ${maxNameLength} символів` };
        }

        players.push(name);
        return { ok: true, player: { view: () => ({ screen: 'play', phase: 'lobby', name }) } };
      },
    },
  };
}
