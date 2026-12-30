/** Everything the TV may show. Everyone in the room sees it, so it never holds a secret. */
export type TvView = {
  phase: 'lobby';
  roomCode: string;
  roundCount: number;
  /** Questions of the rounds, without the final. */
  questionCount: number;
};
