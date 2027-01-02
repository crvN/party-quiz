/** Whom the lobby is waiting for. Everyone sees the TV, so the host's key leaves it after use. */
export type Invite = { to: 'host'; hostKey: string } | { to: 'players'; roomCode: string };

/** Players in the order of joining. A score can be below zero. */
export type Score = { name: string; score: number };

/** A player among the others. Equal scores share a place, and the next one is skipped. */
export type RankedScore = Score & { place: number };

/** What the TV shows of a category: neither the text of a question nor its number. */
export type TvCategory = { name: string; questions: { price: number; played: boolean }[] };

/** A question with everything only the host may know. */
export type HostQuestion = {
  /** The number that names the question in every action of the host. */
  id: number;
  categoryName: string;
  price: number;
  text: string;
  answer: string;
  note: string | null;
};

export type HostCategory = { name: string; questions: (HostQuestion & { played: boolean })[] };

/** The spoken answer of the player who pressed first. It waits for the host to judge it. */
export type HostAttempt = {
  /** The number that names the attempt when the host judges it. */
  id: number;
  player: string;
};

/** Everything the TV may show. Everyone sees it, so an answer waits for its phase. */
export type TvView =
  | {
      screen: 'tv';
      phase: 'lobby';
      invite: Invite;
      roundCount: number;
      /** Questions of the rounds, without the final. */
      questionCount: number;
      /** Names, in the order of joining. */
      players: string[];
    }
  | {
      screen: 'tv';
      phase: 'board';
      roundName: string;
      categories: TvCategory[];
      players: Score[];
      /** The name of the player who chooses the next question. */
      chooser: string;
    }
  | {
      screen: 'tv';
      phase: 'question';
      categoryName: string;
      price: number;
      text: string;
      /** The name of the player who answers now, or null while everyone may press. */
      answering: string | null;
      /**
       * Milliseconds left for the answer, or for the question while nobody answers. The TV counts
       * down by itself, but only the server ends the time.
       */
      timeLeft: number;
      /** All the time there was for it. */
      timeLimit: number;
    }
  | {
      screen: 'tv';
      phase: 'answer';
      categoryName: string;
      price: number;
      text: string;
      answer: string;
    }
  /** The round is over, and the next one has not begun. */
  | {
      screen: 'tv';
      phase: 'scores';
      roundName: string;
      /** Null after the last round: the final comes next. */
      nextRoundName: string | null;
      /** Leaders first. */
      players: RankedScore[];
    };

/** Everything the phone of the host may show. */
export type HostView =
  | {
      screen: 'host';
      phase: 'lobby';
      roomCode: string;
      players: string[];
      /** Why the game cannot start yet, or null when it can. */
      startRefusal: string | null;
    }
  | {
      screen: 'host';
      phase: 'board';
      /** The number that names the round in the actions of the host, from 1. */
      roundNumber: number;
      roundName: string;
      categories: HostCategory[];
    }
  | {
      screen: 'host';
      phase: 'question';
      question: HostQuestion;
      attempt: HostAttempt | null;
      /** A question can return to the board only before the first verdict. */
      canReturn: boolean;
    }
  | {
      screen: 'host';
      phase: 'answer';
      question: HostQuestion;
      /** After the last question the scores come instead of the board. */
      lastInRound: boolean;
    }
  | {
      screen: 'host';
      phase: 'scores';
      roundName: string;
      /** Null after the last round: the final comes next. */
      nextRound: { number: number; name: string } | null;
    };

/** What a player can do now, or whom they wait for. */
export type PlayerStatus =
  | { kind: 'board'; chooser: string }
  /** The player may press: the number goes with the press. */
  | { kind: 'open'; questionId: number }
  /** This player answers now. */
  | { kind: 'attempt' }
  /** Another player answers. `lateBy` is in milliseconds, for those who have pressed too. */
  | { kind: 'other-attempt'; player: string; lateBy: number | null }
  /** This player was wrong and has no more attempts at this question. */
  | { kind: 'out' }
  /** The TV shows the answer. */
  | { kind: 'answer' }
  /** The TV shows the scores of everyone. */
  | { kind: 'round-over'; roundName: string };

/** Everything the phone of one player may show. */
export type PlayerView =
  | { screen: 'play'; phase: 'lobby'; name: string }
  | { screen: 'play'; phase: 'round'; name: string; score: number; status: PlayerStatus };

export type View = TvView | HostView | PlayerView;

/** The part of a view that belongs to one phase. */
export type InPhase<V extends View, P extends V['phase']> = Extract<V, { phase: P }>;
