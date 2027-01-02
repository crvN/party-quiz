import { createCountdown, type Countdown } from './countdown.js';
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
  PlayerStatus,
  PlayerView,
  RankedScore,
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

  // The host names the round too, for the same reason as a question below.

  /** Opens the board of the next round once the current one is over. */
  startRound: (number: number) => Reply;
  /** Ends the round before its last question: nobody can open the others any more. */
  endRound: (number: number) => Reply;

  // The host names the question in every action, so one that comes too late changes nothing.
  // Repeating the last action is safe.

  /** Shows the question to everyone. */
  openQuestion: (id: number) => Reply;
  /** Takes back a question opened by mistake: it can be opened again. */
  returnQuestion: (id: number) => Reply;
  /** Ends the question and shows its answer to everyone. */
  closeQuestion: (id: number) => Reply;
  /** Leaves the answer of a closed question: for the board, or for the scores after the last one. */
  showBoard: (id: number) => Reply;

  // A verdict names the attempt too: the next player may already be answering.

  /** Gives the player the price and the next choice, and closes the question. */
  markCorrect: (questionId: number, attemptId: number) => Reply;
  /** Takes the price from the player, and lets the others press again. */
  markWrong: (questionId: number, attemptId: number) => Reply;
};

export type Player = {
  view: () => PlayerView;
  /** Asks for the attempt at the question: the first to ask gets it. */
  press: (questionId: number) => Reply;
};

/** The reason is for the player, so it is in Ukrainian. */
export type JoinPlayerResult = { ok: true; player: Player } | { ok: false; reason: string };

const maxNameLength = 20;
const minPlayers = 2;
const maxPlayers = 10;

/** How long a question waits for presses, in milliseconds. */
const questionTime = 30_000;
/** How long a player may answer, in milliseconds. */
const answerTime = 10_000;

/** Nobody can tell «Оля» from «оля» by ear, so letter case does not make a name different. */
const sameName = (a: string, b: string) =>
  a.localeCompare(b, 'uk', { sensitivity: 'accent' }) === 0;

/** What lets people into the game: the code is for players, the key only for the host. */
export type Access = { roomCode: string; hostKey: string };

export type CreateGameResult =
  | { ok: true; game: Game }
  | { ok: false; errors: QuestionSetError[] };

export type GameOptions = {
  /** Chance decides who chooses first. Works as `Math.random`, and a test can pass its own. */
  random?: () => number;
  /** Called after time alone has changed the game, so that the screens get their new views. */
  onTimeUp?: () => void;
};

/** Opens a lobby for the question set written in the given text, unless the text has mistakes. */
export function createGame(
  source: string,
  access: Access,
  options: GameOptions = {},
): CreateGameResult {
  const result = parseQuestionSet(source);
  if (!result.ok) return result;
  return { ok: true, game: openLobby(result.questionSet, access, options) };
}

/** The game itself: its state, what each screen sees of it, and what people can do in it. */
function openLobby(
  { rounds }: QuestionSet,
  { roomCode, hostKey }: Access,
  { random = Math.random, onTimeUp = () => {} }: GameOptions,
): Game {
  const boards = layOut(rounds);
  const players: Score[] = [];
  /** The closed questions. */
  const played = new Set<HostQuestion>();
  let hostJoined = false;
  /** All attempts of the game, in the order of their numbers, which start from 1. */
  const attempts: Attempt[] = [];
  /** Replaced only by `moveTo`. The attempt at an open question changes in place. */
  let phase: Phase = { name: 'lobby' };

  // Each screen lists all the phases, so a forgotten one fails the type check.

  // What the TV sees: an answer only once its question is closed

  function tvView(): TvView {
    switch (phase.name) {
      case 'lobby':
        return tvLobby();
      case 'board':
        return tvBoard(phase.round);
      case 'question':
        return tvQuestion(phase);
      case 'answer':
        return tvAnswer(phase.question);
      case 'scores':
        return tvScores(phase.round);
    }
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

  function tvBoard({ board, chooser }: CurrentRound): TvView {
    return {
      screen: 'tv',
      phase: 'board',
      roundName: board.roundName,
      categories: board.categories.map(tvCategory),
      players: players.map(({ name, score }) => ({ name, score })),
      chooser: chooser.name,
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

  function tvQuestion({ question, clock: questionClock, attempt }: QuestionPhase): TvView {
    const { categoryName, price, text } = question;
    const clock = attempt?.clock ?? questionClock;
    return {
      screen: 'tv',
      phase: 'question',
      categoryName,
      price,
      text,
      answering: attempt?.player.name ?? null,
      timeLeft: clock.timeLeft(),
      timeLimit: clock.duration,
    };
  }

  function tvAnswer({ categoryName, price, text, answer }: HostQuestion): TvView {
    return { screen: 'tv', phase: 'answer', categoryName, price, text, answer };
  }

  function tvScores({ number, board }: CurrentRound): TvView {
    return {
      screen: 'tv',
      phase: 'scores',
      roundName: board.roundName,
      nextRoundName: boardOf(number + 1)?.roundName ?? null,
      players: rankPlayers(),
    };
  }

  function rankPlayers(): RankedScore[] {
    const leadersFirst = players.toSorted((a, b) => b.score - a.score);
    return leadersFirst.map(({ name, score }) => ({
      place: 1 + players.filter((other) => other.score > score).length,
      name,
      score,
    }));
  }

  // What the host sees

  function hostView(): HostView {
    switch (phase.name) {
      case 'lobby':
        return hostLobby();
      case 'board':
        return hostBoard(phase.round);
      case 'question':
        return hostQuestion(phase);
      case 'answer':
        return hostAnswer(phase);
      case 'scores':
        return hostScores(phase.round);
    }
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

  function hostBoard({ number, board }: CurrentRound): HostView {
    return {
      screen: 'host',
      phase: 'board',
      roundNumber: number,
      roundName: board.roundName,
      categories: board.categories.map(hostCategory),
    };
  }

  function hostCategory({ name, questions }: Category): HostCategory {
    return {
      name,
      questions: questions.map((question) => ({ ...question, played: played.has(question) })),
    };
  }

  function hostQuestion({ question, attempt }: QuestionPhase): HostView {
    return {
      screen: 'host',
      phase: 'question',
      question,
      attempt: attempt && { id: attempt.id, player: attempt.player.name },
      canReturn: !isJudged(question),
    };
  }

  function hostAnswer({ question, round }: AnswerPhase): HostView {
    return { screen: 'host', phase: 'answer', question, lastInRound: isPlayedOut(round.board) };
  }

  function hostScores({ number, board }: CurrentRound): HostView {
    const next = boardOf(number + 1);
    return {
      screen: 'host',
      phase: 'scores',
      roundName: board.roundName,
      nextRound: next ? { number: number + 1, name: next.roundName } : null,
    };
  }

  // What a player sees: neither the question nor its answer

  function playerView(player: Score): PlayerView {
    switch (phase.name) {
      case 'lobby':
        return { screen: 'play', phase: 'lobby', name: player.name };
      case 'board':
        return playerRound(player, { kind: 'board', chooser: phase.round.chooser.name });
      case 'question':
        return playerRound(player, questionStatus(player, phase));
      case 'answer':
        return playerRound(player, { kind: 'answer' });
      case 'scores':
        return playerRound(player, { kind: 'round-over', roundName: phase.round.board.roundName });
    }
  }

  function playerRound({ name, score }: Score, status: PlayerStatus): PlayerView {
    return { screen: 'play', phase: 'round', name, score, status };
  }

  function questionStatus(player: Score, { question, attempt }: QuestionPhase): PlayerStatus {
    if (isOut(player, question)) return { kind: 'out' };
    if (!attempt) return { kind: 'open', questionId: question.id };
    if (attempt.player === player) return { kind: 'attempt' };
    return {
      kind: 'other-attempt',
      player: attempt.player.name,
      lateBy: attempt.lateBy.get(player) ?? null,
    };
  }

  // What the game knows

  function currentRound(): CurrentRound | null {
    return 'round' in phase ? phase.round : null;
  }

  /** The question on the screens instead of the board, open or with its answer. */
  function shownQuestion(): HostQuestion | null {
    return 'question' in phase ? phase.question : null;
  }

  /** Rounds are numbered from 1. After the last one there is no board. */
  function boardOf(roundNumber: number): Board | undefined {
    return boards[roundNumber - 1];
  }

  function isPlayedOut(board: Board): boolean {
    return questionsOf(board).every((question) => played.has(question));
  }

  function isOut(player: Score, question: HostQuestion): boolean {
    return attempts.some(
      (attempt) =>
        attempt.player === player && attempt.question === question && attempt.verdict === 'wrong',
    );
  }

  function isJudged(question: HostQuestion): boolean {
    return attempts.some((attempt) => attempt.question === question && attempt.verdict !== null);
  }

  /** The only way to another phase: the time of the one that ends stops here. */
  function moveTo(next: Phase): void {
    if (phase.name === 'question') {
      phase.clock.stop();
      phase.attempt?.clock.stop();
    }
    phase = next;
  }

  // What people can do

  function joinHost() {
    hostJoined = true;
  }

  function joinPlayer(input: string): JoinPlayerResult {
    const name = input.trim().replace(/\s+/g, ' ');
    const reason = joinRefusal(name);
    if (reason) return { ok: false, reason };

    const player: Score = { name, score: 0 };
    players.push(player);
    return {
      ok: true,
      player: {
        view: () => playerView(player),
        press: (questionId) => press(player, questionId),
      },
    };
  }

  function start(): Reply {
    if (phase.name !== 'lobby') return { ok: true };
    const reason = startRefusal();
    if (reason) return { ok: false, reason };

    openRound(1);
    return { ok: true };
  }

  function startRound(number: number): Reply {
    // The same request sent twice does not choose the player again.
    if (currentRound()?.number === number) return { ok: true };
    const reason = startRoundRefusal(number);
    if (reason) return { ok: false, reason };

    openRound(number);
    return { ok: true };
  }

  function endRound(number: number): Reply {
    const reason = endRoundRefusal(number);
    if (reason) return { ok: false, reason };

    if (phase.name === 'board') moveTo({ name: 'scores', round: phase.round });
    return { ok: true };
  }

  /** The player with the lowest score chooses first. At the start of the game all are equal. */
  function openRound(number: number): void {
    const lowestScore = Math.min(...players.map(({ score }) => score));
    const candidates = players.filter(({ score }) => score === lowestScore);
    const chooser = candidates[Math.floor(random() * candidates.length)]!;
    moveTo({ name: 'board', round: { number, board: boardOf(number)!, chooser } });
  }

  function openQuestion(id: number): Reply {
    return withQuestion(id, openRefusal, (question) => {
      // The same request sent twice does not start the time again.
      if (phase.name !== 'board') return;
      const clock = createCountdown(questionTime, () => {
        closeQuestion(question.id);
        onTimeUp();
      });
      moveTo({ name: 'question', round: phase.round, question, clock, attempt: null });
      clock.run();
    });
  }

  function returnQuestion(id: number): Reply {
    return withQuestion(id, returnRefusal, () => {
      // The same request sent twice finds the board already there.
      if (phase.name !== 'question') return;
      moveTo({ name: 'board', round: phase.round });
    });
  }

  function closeQuestion(id: number): Reply {
    return withQuestion(id, closeRefusal, (question) => {
      // A late request about an earlier question must not close this one.
      if (phase.name !== 'question' || phase.question !== question) return;
      showAnswer(question, phase.round);
    });
  }

  function showAnswer(question: HostQuestion, round: CurrentRound): void {
    played.add(question);
    moveTo({ name: 'answer', round, question });
  }

  function showBoard(id: number): Reply {
    return withQuestion(id, showBoardRefusal, () => {
      // The same request sent twice finds the board or the scores already there.
      if (phase.name !== 'answer') return;
      const { round } = phase;
      moveTo({ name: isPlayedOut(round.board) ? 'scores' : 'board', round });
    });
  }

  function press(player: Score, questionId: number): Reply {
    return withQuestion(questionId, pressRefusal, (question) => {
      // Only for the types: the refusal has already checked it.
      if (phase.name !== 'question') return;
      // A phone may send a press twice: whoever has or had an attempt gets no other.
      if (phase.attempt?.player === player || isOut(player, question)) return;
      if (phase.attempt) noteLatePress(phase.attempt, player);
      else startAttempt(player, phase);
    });
  }

  function startAttempt(player: Score, questionPhase: QuestionPhase): void {
    const attempt: Attempt = {
      id: attempts.length + 1,
      question: questionPhase.question,
      player,
      startedAt: Date.now(),
      clock: createCountdown(answerTime, () => {
        markWrong(questionPhase.question.id, attempt.id);
        onTimeUp();
      }),
      lateBy: new Map(),
      verdict: null,
    };
    attempts.push(attempt);
    questionPhase.attempt = attempt;
    questionPhase.clock.stop();
    attempt.clock.run();
  }

  function noteLatePress(attempt: Attempt, player: Score): void {
    if (attempt.lateBy.has(player)) return;
    // The clock counts whole milliseconds, but the second press is never as early as the first.
    attempt.lateBy.set(player, Math.max(1, Date.now() - attempt.startedAt));
  }

  function markCorrect(questionId: number, attemptId: number): Reply {
    return judge(questionId, attemptId, 'correct', ({ player, question }, { round }) => {
      player.score += question.price;
      showAnswer(question, { ...round, chooser: player });
    });
  }

  function markWrong(questionId: number, attemptId: number): Reply {
    return judge(questionId, attemptId, 'wrong', ({ player, question }, { clock }) => {
      player.score -= question.price;
      clock.run();
    });
  }

  /** Gives the attempt its verdict. The same verdict sent again changes nothing. */
  function judge(
    questionId: number,
    attemptId: number,
    verdict: Verdict,
    change: (attempt: Attempt, questionPhase: QuestionPhase) => void,
  ): Reply {
    const attempt = attempts.find(({ id }) => id === attemptId);
    if (attempt?.question.id !== questionId) return { ok: false, reason: 'Цієї спроби вже немає' };
    if (attempt.verdict === verdict) return { ok: true };
    if (attempt.verdict) return { ok: false, reason: 'Цю спробу вже оцінено' };
    if (phase.name !== 'question' || phase.attempt !== attempt) {
      return { ok: false, reason: 'Цієї спроби вже немає' };
    }

    attempt.verdict = verdict;
    attempt.clock.stop();
    phase.attempt = null;
    change(attempt, phase);
    return { ok: true };
  }

  /** Finds the question in this round and changes the game, unless there is a reason not to. */
  function withQuestion(
    id: number,
    refusal: (question: HostQuestion) => string | null,
    change: (question: HostQuestion) => void,
  ): Reply {
    const round = currentRound();
    if (!round) return { ok: false, reason: 'Гра ще не почалася' };
    const question = questionsOf(round.board).find((each) => each.id === id);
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

  function startRoundRefusal(number: number): string | null {
    const round = currentRound();
    if (!round) return 'Гра ще не почалася';
    if (number < round.number) return 'Цей раунд уже завершено';
    if (number !== round.number + 1 || number > boards.length) return 'Такого раунду немає';
    if (phase.name !== 'scores') return 'Спершу завершіть цей раунд';
    return null;
  }

  function endRoundRefusal(number: number): string | null {
    const round = currentRound();
    if (!round) return 'Гра ще не почалася';
    if (number < round.number) return 'Цей раунд уже завершено';
    if (number !== round.number) return 'Цей раунд ще не почався';
    if (shownQuestion()) return 'Спершу поверніться до дошки';
    return null;
  }

  function openRefusal(question: HostQuestion): string | null {
    if (phase.name === 'scores') return 'Цей раунд уже завершено';
    if (played.has(question)) return 'Це питання вже зігране';
    if (isAnotherShown(question)) return 'Зараз відкрите інше питання';
    return null;
  }

  function returnRefusal(question: HostQuestion): string | null {
    if (played.has(question)) return 'Це питання вже зігране';
    if (isAnotherShown(question)) return 'Це питання не відкрите';
    if (isJudged(question)) return 'Відповідь уже оцінено: питання можна лише закрити';
    return null;
  }

  function closeRefusal(question: HostQuestion): string | null {
    if (played.has(question)) return null;
    if (shownQuestion() !== question) return 'Це питання не відкрите';
    if (phase.name === 'question' && phase.attempt) return 'Спершу оцініть спробу';
    return null;
  }

  function pressRefusal(question: HostQuestion): string | null {
    if (phase.name === 'question' && phase.question === question) return null;
    return 'Це питання не відкрите';
  }

  function showBoardRefusal(question: HostQuestion): string | null {
    if (isAnotherShown(question)) return 'Зараз відкрите інше питання';
    if (phase.name === 'question') return 'Спершу закрийте питання';
    return null;
  }

  function isAnotherShown(question: HostQuestion): boolean {
    const shown = shownQuestion();
    return shown !== null && shown !== question;
  }

  return {
    tvView,
    hostView,
    joinHost,
    joinPlayer,
    start,
    startRound,
    endRound,
    openQuestion,
    returnQuestion,
    closeQuestion,
    showBoard,
    markCorrect,
    markWrong,
  };
}

type Verdict = 'correct' | 'wrong';

/** One player answers one question. */
type Attempt = {
  id: number;
  question: HostQuestion;
  player: Score;
  startedAt: number;
  /** The time for the answer. */
  clock: Countdown;
  /** How many milliseconds later the others have pressed. */
  lateBy: Map<Score, number>;
  /** Missing until the host judges it. A cancelled attempt never gets one. */
  verdict: Verdict | null;
};

/** The questions of one round, ready for the host. */
type Board = { roundName: string; categories: Category[] };
type Category = { name: string; questions: HostQuestion[] };

type CurrentRound = {
  /** From 1. */
  number: number;
  board: Board;
  /** The player who names the next question. */
  chooser: Score;
};

/** What is happening in the game, with everything that exists only meanwhile. */
type Phase =
  | { name: 'lobby' }
  | { name: 'board'; round: CurrentRound }
  | QuestionPhase
  | AnswerPhase
  /** The round is over, and the next one has not begun. */
  | { name: 'scores'; round: CurrentRound };

/** Players may press. */
type QuestionPhase = {
  name: 'question';
  round: CurrentRound;
  question: HostQuestion;
  /** The time of the question: it stands still during an attempt. */
  clock: Countdown;
  /** The attempt that waits for the host. Nobody gets another until it is judged or cancelled. */
  attempt: Attempt | null;
};

/** The question is closed, and everyone sees its answer. */
type AnswerPhase = { name: 'answer'; round: CurrentRound; question: HostQuestion };

function questionsOf(board: Board): HostQuestion[] {
  return board.categories.flatMap((category) => category.questions);
}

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
