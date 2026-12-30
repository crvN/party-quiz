import { parseQuestionSet, type QuestionSetError } from './questionSet.js';
import type { TvView } from './views.js';

export type Game = { tvView: () => TvView };

export type CreateGameResult =
  | { ok: true; game: Game }
  | { ok: false; errors: QuestionSetError[] };

/** Opens a lobby for the question set written in the given text, unless the text has mistakes. */
export function createGame(source: string, roomCode: string): CreateGameResult {
  const result = parseQuestionSet(source);
  if (!result.ok) return result;

  const { rounds } = result.questionSet;
  const categories = rounds.flatMap((round) => round.categories);

  return {
    ok: true,
    game: {
      tvView: () => ({
        phase: 'lobby',
        roomCode,
        roundCount: rounds.length,
        questionCount: categories.flatMap((category) => category.questions).length,
      }),
    },
  };
}
