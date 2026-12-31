import type { Reply } from './messages.js';
import {
  parseQuestionSet,
  type Question,
  type QuestionSet,
  type QuestionSetError,
  type Round,
} from './questionSet.js';
import type {
  HostCategory,
  HostQuestion,
  HostView,
  PlayerView,
  Score,
  TvCategory,
  TvView,
} from './views.js';

export type Game = {
  tvView: () => TvView;
  hostView: () => HostView;
  joinHost: () => void;
  joinPlayer: (name: string) => JoinPlayerResult;
  /** Opens the first round. A game that has already started stays as it is. */
  start: () => Reply;

  // The host names the question in every action, so one that comes too late changes nothing.
  // Repeating the last action is safe.

  /** Shows the question to everyone. */
  openQuestion: (id: number) => Reply;
  /** Takes back a question opened by mistake: it can be opened again. */
  returnQuestion: (id: number) => Reply;
  /** Ends the question and shows its answer to everyone. */
  closeQuestion: (id: number) => Reply;
  /** Leaves the answer of a closed question. */
  showBoard: (id: number) => Reply;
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

/**
 * Opens a lobby for the question set written in the given text, unless the text has mistakes.
 * Chance decides who chooses first; a test can pass its own `random`, which works as `Math.random`.
 */
export function createGame(
  source: string,
  access: Access,
  random: () => number = Math.random,
): CreateGameResult {
  const result = parseQuestionSet(source);
  if (!result.ok) return result;
  return { ok: true, game: openLobby(result.questionSet, access, random) };
}

/** The game itself: its state, what each screen sees of it, and what people can do in it. */
function openLobby(
  { rounds }: QuestionSet,
  { roomCode, hostKey }: Access,
  random: () => number,
): Game {
  const boards = layOut(rounds);
  const players: Score[] = [];
  /** The closed questions. */
  const played = new Set<HostQuestion>();
  let hostJoined = false;
  /** Missing until the host starts the game. */
  let round: { board: Board; chooser: Score } | undefined;
  /** The question on the screens instead of the board. Once closed, it shows its answer. */
  let shown: HostQuestion | null = null;

  // What each screen sees

  function tvView(): TvView {
    if (!round) return tvLobby();
    if (shown) return tvQuestion(shown);

    return {
      screen: 'tv',
      phase: 'board',
      roundName: round.board.roundName,
      categories: round.board.categories.map(tvCategory),
      players: players.map(({ name, score }) => ({ name, score })),
      chooser: round.chooser.name,
    };
  }

  function tvLobby(): TvView {
    return {
      screen: 'tv',
      phase: 'lobby',
      invite: hostJoined ? { to: 'players', roomCode } : { to: 'host', hostKey },
      roundCount: rounds.length,
      questionCount: countQuestions(rounds),
      players: players.map(({ name }) => name),
    };
  }

  function tvCategory({ name, questions }: Category): TvCategory {
    return {
      name,
      questions: questions.map((question) => ({
        price: question.price,
        played: played.has(question),
      })),
    };
  }

  function tvQuestion(question: HostQuestion): TvView {
    const { categoryName, price, text, answer } = question;
    if (!played.has(question)) return { screen: 'tv', phase: 'question', categoryName, price, text };
    return { screen: 'tv', phase: 'answer', categoryName, price, text, answer };
  }

  function hostView(): HostView {
    if (!round) return hostLobby();
    if (shown) {
      return { screen: 'host', phase: played.has(shown) ? 'answer' : 'question', question: shown };
    }

    return {
      screen: 'host',
      phase: 'board',
      roundName: round.board.roundName,
      categories: round.board.categories.map(hostCategory),
    };
  }

  function hostLobby(): HostView {
    return {
      screen: 'host',
      phase: 'lobby',
      roomCode,
      players: players.map(({ name }) => name),
      startRefusal: startRefusal(),
    };
  }

  function hostCategory({ name, questions }: Category): HostCategory {
    return {
      name,
      questions: questions.map((question) => ({ ...question, played: played.has(question) })),
    };
  }

  function playerView(name: string): PlayerView {
    if (round) return { screen: 'play', phase: 'round', name, roundName: round.board.roundName };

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

    players.push({ name, score: 0 });
    return { ok: true, player: { view: () => playerView(name) } };
  }

  function start(): Reply {
    if (round) return { ok: true };
    const reason = startRefusal();
    if (reason) return { ok: false, reason };

    const chooser = players[Math.floor(random() * players.length)]!;
    round = { board: boards[0]!, chooser };
    return { ok: true };
  }

  function openQuestion(id: number): Reply {
    return withQuestion(id, openRefusal, (question) => {
      shown = question;
    });
  }

  function returnQuestion(id: number): Reply {
    return withQuestion(id, returnRefusal, () => {
      shown = null;
    });
  }

  function closeQuestion(id: number): Reply {
    return withQuestion(id, closeRefusal, (question) => {
      played.add(question);
    });
  }

  function showBoard(id: number): Reply {
    return withQuestion(id, showBoardRefusal, () => {
      shown = null;
    });
  }

  /** Finds the question in this round and changes the game, unless there is a reason not to. */
  function withQuestion(
    id: number,
    refusal: (question: HostQuestion) => string | null,
    change: (question: HostQuestion) => void,
  ): Reply {
    if (!round) return { ok: false, reason: 'Гра ще не почалася' };
    const questions = round.board.categories.flatMap((category) => category.questions);
    const question = questions.find((each) => each.id === id);
    if (!question) return { ok: false, reason: 'Такого питання немає в цьому раунді' };
    const reason = refusal(question);
    if (reason) return { ok: false, reason };

    change(question);
    return { ok: true };
  }

  // Why it may be refused: a reason in Ukrainian, or null when it is allowed

  function joinRefusal(name: string): string | null {
    if (players.length >= maxPlayers) return 'Гра заповнена';
    if (!name) return 'Введіть імʼя';
    if (name.length > maxNameLength) return `Імʼя задовге: до ${maxNameLength} символів`;
    if (players.some((player) => sameName(player.name, name))) {
      return 'Це імʼя вже зайняте. Оберіть інше.';
    }
    return null;
  }

  function startRefusal(): string | null {
    if (players.length >= minPlayers) return null;
    return `Щоб почати, потрібно щонайменше ${minPlayers} гравці`;
  }

  function openRefusal(question: HostQuestion): string | null {
    if (played.has(question)) return 'Це питання вже зігране';
    if (shown && shown !== question) return 'Зараз відкрите інше питання';
    return null;
  }

  function returnRefusal(question: HostQuestion): string | null {
    if (played.has(question)) return 'Це питання вже зігране';
    if (shown && shown !== question) return 'Це питання не відкрите';
    return null;
  }

  function closeRefusal(question: HostQuestion): string | null {
    if (shown === question || played.has(question)) return null;
    return 'Це питання не відкрите';
  }

  function showBoardRefusal(question: HostQuestion): string | null {
    if (shown && shown !== question) return 'Зараз відкрите інше питання';
    if (shown && !played.has(shown)) return 'Спершу закрийте питання';
    return null;
  }

  return {
    tvView,
    hostView,
    joinHost,
    joinPlayer,
    start,
    openQuestion,
    returnQuestion,
    closeQuestion,
    showBoard,
  };
}

/** The questions of one round, ready for the host. */
type Board = { roundName: string; categories: Category[] };
type Category = { name: string; questions: HostQuestion[] };

/** Numbers the questions through all rounds, so a late action never fits a question of another. */
function layOut(rounds: Round[]): Board[] {
  let lastId = 0;

  function layOutQuestion(categoryName: string, { price, text, answer }: Question): HostQuestion {
    lastId += 1;
    return { id: lastId, categoryName, price, text, answer: answer.text, note: answer.note };
  }

  function layOutRound({ name: roundName, categories }: Round): Board {
    return {
      roundName,
      categories: categories.map(({ name, questions }) => ({
        name,
        questions: questions.map((question) => layOutQuestion(name, question)),
      })),
    };
  }

  return rounds.map(layOutRound);
}

function countQuestions(rounds: Round[]): number {
  const categories = rounds.flatMap((round) => round.categories);
  return categories.flatMap((category) => category.questions).length;
}
