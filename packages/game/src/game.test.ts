import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createGame, type Game, type Player } from './index.js';

const questionSet = `# Раунд 1

## Кіно 90-х
100: Як звали корабель, на якому пливли Джек і Роуз?
= Титанік

200: Хто зіграв Нео в «Матриці»?
= Кіану Рівз (досить прізвища)

## Музика
150: Хто написав «Щедрик»?
= Микола Леонтович

# Раунд 2

## Космос
500: Яка планета найбільша?
= Юпітер

# Фінал
Натяк: Космос
Питання: Яка планета обертається навколо Сонця «лежачи на боці»?
= Уран
`;

// The game runs on time, so in every test it stands still until the test moves it.
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const access = { roomCode: '4821', hostKey: 'host-key' };

function openLobby() {
  const result = createGame(questionSet, access);
  if (!result.ok) throw new Error('The question set was rejected');
  return result.game;
}

test('a new lobby invites the host, and the TV sees nothing of the questions but their counts', () => {
  // An exact match: any question or answer in the view fails the test.
  expect(openLobby().tvView()).toEqual({
    screen: 'tv',
    phase: 'lobby',
    invite: { to: 'host', hostKey: 'host-key' },
    roundCount: 2,
    questionCount: 4,
    players: [],
  });
});

test('once the host has joined, the TV invites the players and drops the key of the host', () => {
  const game = openLobby();

  game.joinHost();

  expect(game.tvView()).toMatchObject({ invite: { to: 'players', roomCode: '4821' } });
  expect(JSON.stringify(game.tvView())).not.toContain('host-key');
});

test('a player who joins appears on the TV and on the phone of the host', () => {
  const game = openLobby();
  game.joinHost();

  const olia = game.joinPlayer('Оля');
  game.joinPlayer('Тарас');

  if (!olia.ok) throw new Error('The player was refused');
  expect(olia.player.view()).toEqual({ screen: 'play', phase: 'lobby', name: 'Оля' });
  expect(game.tvView()).toMatchObject({ players: ['Оля', 'Тарас'] });
  expect(game.hostView()).toEqual({
    screen: 'host',
    phase: 'lobby',
    roomCode: '4821',
    players: ['Оля', 'Тарас'],
    startRefusal: null,
  });
});

test('extra spaces in a name are dropped', () => {
  const game = openLobby();

  game.joinPlayer('  Оля   К ');

  expect(game.tvView()).toMatchObject({ players: ['Оля К'] });
});

test.each([
  ['empty', '   ', 'Введіть імʼя'],
  ['longer than 20 characters', 'О'.repeat(21), 'Імʼя задовге: до 20 символів'],
])('a name that is %s is refused with a reason', (_, name, reason) => {
  const game = openLobby();

  expect(game.joinPlayer(name)).toEqual({ ok: false, reason });
  expect(game.tvView()).toMatchObject({ players: [] });
});

test.each(['Оля', 'оля', ' ОЛЯ '])('the name %j is refused when Оля is already in the game', (name) => {
  const game = openLobby();
  game.joinPlayer('Оля');

  expect(game.joinPlayer(name)).toEqual({
    ok: false,
    reason: 'Це імʼя вже зайняте. Оберіть інше.',
  });
  expect(game.tvView()).toMatchObject({ players: ['Оля'] });
});

test('a game takes 10 players and tells the next one that it is full', () => {
  const game = openLobby();
  for (let number = 1; number <= 10; number += 1) {
    expect(game.joinPlayer(`Гравець ${number}`).ok).toBe(true);
  }

  expect(game.joinPlayer('Оля')).toEqual({ ok: false, reason: 'Гра заповнена' });
  expect(game.tvView()).toMatchObject({ players: { length: 10 } });
});

test('the host can start the game only when there are 2 players', () => {
  const game = openLobby();
  game.joinHost();
  game.joinPlayer('Оля');
  const reason = 'Щоб почати, потрібно щонайменше 2 гравці';

  expect(game.hostView()).toMatchObject({ phase: 'lobby', startRefusal: reason });
  expect(game.start()).toEqual({ ok: false, reason });
  expect(game.tvView()).toMatchObject({ phase: 'lobby' });

  game.joinPlayer('Тарас');

  expect(game.hostView()).toMatchObject({ phase: 'lobby', startRefusal: null });
  expect(game.start()).toEqual({ ok: true });
});

/** A started game of Оля and Тарас. The random number decides who chooses first. */
function startGame({ source = questionSet, random = 0 as number | (() => number), onTimeUp = () => {} } = {}) {
  const chance = typeof random === 'number' ? () => random : random;
  const result = createGame(source, access, { random: chance, onTimeUp });
  if (!result.ok) throw new Error('The question set was rejected');
  const { game } = result;
  game.joinHost();
  const olia = game.joinPlayer('Оля');
  const taras = game.joinPlayer('Тарас');
  if (!olia.ok || !taras.ok) throw new Error('The player was refused');
  game.start();
  return { game, olia: olia.player, taras: taras.player };
}

test('a started game shows the TV the prices, the scores and who chooses, but no questions', () => {
  const { game, olia } = startGame();

  // Exact matches: any question or answer in a view fails the test.
  expect(game.tvView()).toEqual({
    screen: 'tv',
    phase: 'board',
    roundName: 'Раунд 1',
    categories: [
      {
        name: 'Кіно 90-х',
        questions: [
          { price: 100, played: false },
          { price: 200, played: false },
        ],
      },
      { name: 'Музика', questions: [{ price: 150, played: false }] },
    ],
    players: [
      { name: 'Оля', score: 0 },
      { name: 'Тарас', score: 0 },
    ],
    chooser: 'Оля',
  });
  expect(olia.view()).toEqual({
    screen: 'play',
    phase: 'round',
    name: 'Оля',
    score: 0,
    status: { kind: 'board', chooser: 'Оля' },
  });
});

test.each([
  [0, 'Оля'],
  [0.49, 'Оля'],
  [0.5, 'Тарас'],
  [0.99, 'Тарас'],
])('chance %d gives the first choice to %s', (random, chooser) => {
  expect(startGame({ random }).game.tvView()).toMatchObject({ chooser });
});

test('the host sees every question of the round with its answer, the note apart from it', () => {
  // Saved on Windows, with rounds of any size, English text and all kinds of brackets.
  const source = [
    '\uFEFF# Round one',
    '## IT',
    '50: What does "URL: address" mean?',
    '= Uniform Resource Locator (accept: web address)',
    '## Кіно',
    '100: Хто зіграв Нео?',
    '= Кіану Рівз   (досить прізвища (Рівз))',
    '1000: Який фільм вийшов 1999 року?',
    '= Матриця (1999) (рік не обовʼязковий)',
    '7: Як викликати f?',
    '= f(x)',
    '8: Яка планета найменша?',
    '= Меркурій (Mercury).',
    '# Раунд 2',
    '## Космос',
    '500: Яка планета найбільша?',
    '= Юпітер',
    '# Фінал',
    'Натяк: Космос',
    'Питання: Яка планета лежить на боці?',
    '= Уран',
    '',
  ].join('\r\n');

  const { game } = startGame({ source });

  const it = { categoryName: 'IT', played: false };
  const cinema = { categoryName: 'Кіно', played: false };
  expect(game.hostView()).toEqual({
    screen: 'host',
    phase: 'board',
    roundNumber: 1,
    roundName: 'Round one',
    categories: [
      {
        name: 'IT',
        questions: [
          {
            ...it,
            id: 1,
            price: 50,
            text: 'What does "URL: address" mean?',
            answer: 'Uniform Resource Locator',
            note: 'accept: web address',
          },
        ],
      },
      {
        name: 'Кіно',
        questions: [
          {
            ...cinema,
            id: 2,
            price: 100,
            text: 'Хто зіграв Нео?',
            answer: 'Кіану Рівз',
            note: 'досить прізвища (Рівз)',
          },
          {
            ...cinema,
            id: 3,
            price: 1000,
            text: 'Який фільм вийшов 1999 року?',
            answer: 'Матриця (1999)',
            note: 'рік не обовʼязковий',
          },
          { ...cinema, id: 4, price: 7, text: 'Як викликати f?', answer: 'f(x)', note: null },
          {
            ...cinema,
            id: 5,
            price: 8,
            text: 'Яка планета найменша?',
            answer: 'Меркурій',
            note: 'Mercury',
          },
        ],
      },
    ],
  });
});

test('starting a game that has already started changes nothing', () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  game.start();
  const before = game.tvView();

  expect(game.start()).toEqual({ ok: true });
  expect(game.tvView()).toEqual(before);
});

// Numbers of questions in the set above: 1 and 2 are about films, 3 is about music, 4 is in round 2.

test('an open question is on the TV without its answer, and only the host has the answer', () => {
  const { game, olia } = startGame();

  expect(game.openQuestion(2)).toEqual({ ok: true });

  // Exact matches: an answer or a note in the view of the TV or a player fails the test.
  expect(game.tvView()).toEqual({
    screen: 'tv',
    phase: 'question',
    categoryName: 'Кіно 90-х',
    price: 200,
    text: 'Хто зіграв Нео в «Матриці»?',
    answering: null,
    timeLeft: 30_000,
    timeLimit: 30_000,
  });
  expect(olia.view()).toEqual({
    screen: 'play',
    phase: 'round',
    name: 'Оля',
    score: 0,
    status: { kind: 'open', questionId: 2 },
  });
  expect(game.hostView()).toEqual({
    screen: 'host',
    phase: 'question',
    question: {
      id: 2,
      categoryName: 'Кіно 90-х',
      price: 200,
      text: 'Хто зіграв Нео в «Матриці»?',
      answer: 'Кіану Рівз',
      note: 'досить прізвища',
    },
    attempt: null,
    canReturn: true,
  });
});

test('a closed question shows its answer on the TV, then everyone returns to the board', () => {
  const { game, olia } = startGame({ random: 0.9 });
  game.openQuestion(2);

  expect(game.closeQuestion(2)).toEqual({ ok: true });

  // An exact match: the note stays with the host.
  expect(game.tvView()).toEqual({
    screen: 'tv',
    phase: 'answer',
    categoryName: 'Кіно 90-х',
    price: 200,
    text: 'Хто зіграв Нео в «Матриці»?',
    answer: 'Кіану Рівз',
  });
  expect(game.hostView()).toMatchObject({ phase: 'answer', question: { id: 2 } });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'answer' } });

  expect(game.showBoard(2)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({
    phase: 'board',
    categories: [{ questions: [{ played: false }, { played: true }] }, { questions: [{ played: false }] }],
    players: [
      { name: 'Оля', score: 0 },
      { name: 'Тарас', score: 0 },
    ],
    chooser: 'Тарас',
  });
  expect(game.hostView()).toMatchObject({
    phase: 'board',
    categories: [{ questions: [{ played: false }, { played: true }] }, {}],
  });
});

test('a question opened by mistake returns to the board as if it was never opened', () => {
  const { game } = startGame({ random: 0.9 });
  const [tvBefore, hostBefore] = [game.tvView(), game.hostView()];
  game.openQuestion(2);

  expect(game.returnQuestion(2)).toEqual({ ok: true });

  expect(game.tvView()).toEqual(tvBefore);
  expect(game.hostView()).toEqual(hostBefore);
  expect(game.openQuestion(2)).toEqual({ ok: true });
  expect(game.tvView()).toMatchObject({ phase: 'question', price: 200 });
});

type Action = 'openQuestion' | 'returnQuestion' | 'closeQuestion' | 'showBoard';
type Step = [Action, number];

test.each<{ name: string; before: Step[]; step: Step; reason: string }>([
  {
    name: 'a played question cannot be opened again',
    before: [['openQuestion', 1], ['closeQuestion', 1], ['showBoard', 1]],
    step: ['openQuestion', 1],
    reason: 'Це питання вже зігране',
  },
  {
    name: 'a question cannot be opened again while its answer is shown',
    before: [['openQuestion', 1], ['closeQuestion', 1]],
    step: ['openQuestion', 1],
    reason: 'Це питання вже зігране',
  },
  {
    name: 'a closed question cannot return to the board as unplayed',
    before: [['openQuestion', 1], ['closeQuestion', 1]],
    step: ['returnQuestion', 1],
    reason: 'Це питання вже зігране',
  },
  {
    name: 'a second question cannot be opened over the first',
    before: [['openQuestion', 1]],
    step: ['openQuestion', 2],
    reason: 'Зараз відкрите інше питання',
  },
  {
    name: 'an action meant for another question does not close this one',
    before: [['openQuestion', 1]],
    step: ['closeQuestion', 2],
    reason: 'Це питання не відкрите',
  },
  {
    name: 'an action meant for another question does not return this one',
    before: [['openQuestion', 1]],
    step: ['returnQuestion', 2],
    reason: 'Це питання не відкрите',
  },
  {
    name: 'an open question cannot be left without closing it',
    before: [['openQuestion', 1]],
    step: ['showBoard', 1],
    reason: 'Спершу закрийте питання',
  },
  {
    name: 'a late return to the board does not hide the next answer',
    before: [
      ['openQuestion', 1],
      ['closeQuestion', 1],
      ['showBoard', 1],
      ['openQuestion', 2],
      ['closeQuestion', 2],
    ],
    step: ['showBoard', 1],
    reason: 'Зараз відкрите інше питання',
  },
  {
    name: 'a question of the next round cannot be opened',
    before: [],
    step: ['openQuestion', 4],
    reason: 'Такого питання немає в цьому раунді',
  },
])('$name', ({ before, step: [action, id], reason }) => {
  const { game } = startGame();
  for (const [earlier, earlierId] of before) expect(game[earlier](earlierId)).toEqual({ ok: true });
  const [tvBefore, hostBefore] = [game.tvView(), game.hostView()];

  expect(game[action](id)).toEqual({ ok: false, reason });

  expect(game.tvView()).toEqual(tvBefore);
  expect(game.hostView()).toEqual(hostBefore);
});

// The answer of the server can get lost, so the phone of the host may send the same action twice.
test.each<Step[][]>([
  [[['openQuestion', 1]]],
  [[['openQuestion', 1], ['returnQuestion', 1]]],
  [[['openQuestion', 1], ['closeQuestion', 1]]],
  [[['openQuestion', 1], ['closeQuestion', 1], ['showBoard', 1]]],
])('repeating the last of %j succeeds and changes nothing', (steps) => {
  const { game } = startGame();
  for (const [action, id] of steps) game[action](id);
  const before = game.tvView();
  const [action, id] = steps.at(-1)!;

  expect(game[action](id)).toEqual({ ok: true });

  expect(game.tvView()).toEqual(before);
});

test.each<Action>(['openQuestion', 'returnQuestion', 'closeQuestion', 'showBoard'])(
  'before the start %s is refused',
  (action) => {
    const game = openLobby();

    expect(game[action](1)).toEqual({ ok: false, reason: 'Гра ще не почалася' });
    expect(game.tvView()).toMatchObject({ phase: 'lobby' });
  },
);

/** A game of Оля and Тарас where question 2, which costs 200, is open. Оля chose it. */
function startQuestion() {
  const started = startGame();
  started.game.openQuestion(2);
  return started;
}

/** The number of the attempt that the host is asked to judge. */
function attemptId(game: Game): number {
  const view = game.hostView();
  if (view.phase !== 'question' || !view.attempt) throw new Error('There is no attempt');
  return view.attempt.id;
}

test('the first to press gets the attempt, and the others have to wait', () => {
  const { game, olia, taras } = startQuestion();
  expect(olia.view()).toMatchObject({ status: { kind: 'open', questionId: 2 } });
  expect(taras.view()).toMatchObject({ status: { kind: 'open', questionId: 2 } });

  expect(taras.press(2)).toEqual({ ok: true });

  expect(taras.view()).toMatchObject({ status: { kind: 'attempt' } });
  expect(olia.view()).toMatchObject({
    status: { kind: 'other-attempt', player: 'Тарас', lateBy: null },
  });
  expect(game.hostView()).toMatchObject({
    phase: 'question',
    attempt: { player: 'Тарас' },
    canReturn: true,
  });
});

test('whoever presses during the attempt of another learns how late it was, and it is no attempt', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);
  vi.advanceTimersByTime(84);

  expect(olia.press(2)).toEqual({ ok: true });
  // A second press does not make it later.
  vi.advanceTimersByTime(500);
  olia.press(2);

  expect(olia.view()).toMatchObject({
    status: { kind: 'other-attempt', player: 'Тарас', lateBy: 84 },
  });
  expect(taras.view()).toMatchObject({ status: { kind: 'attempt' } });

  game.markWrong(2, attemptId(game));

  expect(olia.view()).toMatchObject({ status: { kind: 'open', questionId: 2 } });
  olia.press(2);
  expect(olia.view()).toMatchObject({ status: { kind: 'attempt' } });
});

test('a second press of the same player changes nothing, even after a wrong answer', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);

  expect(taras.press(2)).toEqual({ ok: true });
  expect(taras.view()).toMatchObject({ status: { kind: 'attempt' } });

  game.markWrong(2, attemptId(game));

  expect(taras.press(2)).toEqual({ ok: true });
  expect(taras.view()).toMatchObject({ status: { kind: 'out' } });
  expect(olia.view()).toMatchObject({ status: { kind: 'open' } });
  expect(game.hostView()).toMatchObject({ attempt: null });
});

test('a correct answer brings the price and the next choice, and closes the question', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);

  expect(game.markCorrect(2, attemptId(game))).toEqual({ ok: true });

  expect(taras.view()).toMatchObject({ score: 200, status: { kind: 'answer' } });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'answer' } });
  expect(game.tvView()).toMatchObject({ phase: 'answer', answer: 'Кіану Рівз' });
  expect(game.hostView()).toMatchObject({ phase: 'answer' });

  game.showBoard(2);

  expect(game.tvView()).toMatchObject({
    categories: [{ questions: [{ played: false }, { played: true }] }, {}],
    players: [
      { name: 'Оля', score: 0 },
      { name: 'Тарас', score: 200 },
    ],
    chooser: 'Тарас',
  });
  expect(olia.view()).toMatchObject({ status: { kind: 'board', chooser: 'Тарас' } });
});

test('a wrong answer costs the price, and when everyone is wrong the host closes the question', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);

  expect(game.markWrong(2, attemptId(game))).toEqual({ ok: true });

  expect(taras.view()).toMatchObject({ score: -200, status: { kind: 'out' } });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'open' } });
  expect(game.hostView()).toMatchObject({ phase: 'question', attempt: null, canReturn: false });

  olia.press(2);
  // Тарас cannot answer, so the attempt of another is no news for him.
  expect(taras.view()).toMatchObject({ status: { kind: 'out' } });
  game.markWrong(2, attemptId(game));

  expect(game.tvView()).toMatchObject({ phase: 'question' });
  expect(game.closeQuestion(2)).toEqual({ ok: true });
  game.showBoard(2);
  expect(game.tvView()).toMatchObject({
    players: [
      { name: 'Оля', score: -200 },
      { name: 'Тарас', score: -200 },
    ],
    chooser: 'Оля',
  });
});

test('the same verdict sent twice counts once and does not touch the next attempt', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);
  const first = attemptId(game);
  game.markWrong(2, first);
  olia.press(2);
  const second = attemptId(game);

  expect(game.markWrong(2, first)).toEqual({ ok: true });

  expect(taras.view()).toMatchObject({ score: -200 });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'attempt' } });

  game.markCorrect(2, second);
  expect(game.markCorrect(2, second)).toEqual({ ok: true });
  expect(olia.view()).toMatchObject({ score: 200 });
});

test('a verdict cannot be turned into the opposite one', () => {
  const { game, taras } = startQuestion();
  taras.press(2);
  const id = attemptId(game);
  game.markWrong(2, id);

  expect(game.markCorrect(2, id)).toEqual({ ok: false, reason: 'Цю спробу вже оцінено' });
  expect(taras.view()).toMatchObject({ score: -200, status: { kind: 'out' } });
});

test('the host cannot close the question during an attempt', () => {
  const { game, taras } = startQuestion();
  taras.press(2);

  expect(game.closeQuestion(2)).toEqual({ ok: false, reason: 'Спершу оцініть спробу' });

  expect(taras.view()).toMatchObject({ status: { kind: 'attempt' } });
  expect(game.tvView()).toMatchObject({ phase: 'question' });
});

test('returning the question to the board cancels the attempt', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);
  const cancelled = attemptId(game);

  expect(game.returnQuestion(2)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({
    phase: 'board',
    players: [{ score: 0 }, { score: 0 }],
    chooser: 'Оля',
  });
  game.openQuestion(2);
  expect(taras.view()).toMatchObject({ status: { kind: 'open' } });
  // A verdict that comes this late fits neither the cancelled attempt nor the new one.
  olia.press(2);
  expect(game.markWrong(2, cancelled)).toEqual({ ok: false, reason: 'Цієї спроби вже немає' });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'attempt' } });
});

test('once an answer has been judged, the question cannot return to the board', () => {
  const { game, olia, taras } = startQuestion();
  taras.press(2);
  game.markWrong(2, attemptId(game));
  const refusal = { ok: false, reason: 'Відповідь уже оцінено: питання можна лише закрити' };

  expect(game.returnQuestion(2)).toEqual(refusal);
  olia.press(2);
  expect(game.hostView()).toMatchObject({ attempt: { player: 'Оля' }, canReturn: false });
  expect(game.returnQuestion(2)).toEqual(refusal);

  expect(olia.view()).toMatchObject({ status: { kind: 'attempt' } });
});

test('a press or a verdict meant for another question changes nothing', () => {
  const { game, olia, taras } = startQuestion();

  expect(olia.press(1)).toEqual({ ok: false, reason: 'Це питання не відкрите' });
  expect(olia.view()).toMatchObject({ status: { kind: 'open' } });

  taras.press(2);
  expect(game.markWrong(1, attemptId(game))).toEqual({
    ok: false,
    reason: 'Цієї спроби вже немає',
  });
  expect(taras.view()).toMatchObject({ score: 0, status: { kind: 'attempt' } });
});

test('a press that comes after the question is closed changes nothing', () => {
  const { game, olia } = startQuestion();
  game.closeQuestion(2);

  expect(olia.press(2)).toEqual({ ok: false, reason: 'Це питання не відкрите' });

  expect(olia.view()).toMatchObject({ status: { kind: 'answer' } });
});

test('a player cannot press before the start', () => {
  const olia = openLobby().joinPlayer('Оля');
  if (!olia.ok) throw new Error('The player was refused');

  expect(olia.player.press(1)).toEqual({ ok: false, reason: 'Гра ще не почалася' });
});

/** Plays questions of round 1 until none is left. Nobody answers. */
function playRound(game: Game, ids = [1, 2, 3]) {
  for (const id of ids) {
    game.openQuestion(id);
    game.closeQuestion(id);
    game.showBoard(id);
  }
}

/** Gives the player a mistake in the question, which then closes. */
function makeMistake(game: Game, player: Player, questionId: number) {
  game.openQuestion(questionId);
  player.press(questionId);
  game.markWrong(questionId, attemptId(game));
  game.closeQuestion(questionId);
  game.showBoard(questionId);
}

test('after the last question of a round everyone sees the scores, leaders first', () => {
  const { game, olia, taras } = startGame();
  playRound(game, [1, 3]);
  game.openQuestion(2);
  taras.press(2);
  game.markCorrect(2, attemptId(game));

  // The answer is still on the TV, and the host is told where the way from it leads.
  expect(game.tvView()).toMatchObject({ phase: 'answer' });
  expect(game.hostView()).toMatchObject({ phase: 'answer', lastInRound: true });
  game.showBoard(2);

  expect(game.tvView()).toEqual({
    screen: 'tv',
    phase: 'scores',
    roundName: 'Раунд 1',
    nextRoundName: 'Раунд 2',
    players: [
      { place: 1, name: 'Тарас', score: 200 },
      { place: 2, name: 'Оля', score: 0 },
    ],
  });
  expect(game.hostView()).toEqual({
    screen: 'host',
    phase: 'scores',
    roundName: 'Раунд 1',
    nextRound: { number: 2, name: 'Раунд 2' },
  });
  expect(olia.view()).toMatchObject({
    score: 0,
    status: { kind: 'round-over', roundName: 'Раунд 1' },
  });
});

test('players with equal scores share a place', () => {
  const { game, olia } = startGame();
  const nina = game.joinPlayer('Ніна');
  if (!nina.ok) throw new Error('The player was refused');
  makeMistake(game, olia, 1);
  playRound(game, [2, 3]);
  expect(game.tvView()).toMatchObject({
    players: [
      { place: 1, name: 'Тарас' },
      { place: 1, name: 'Ніна' },
      { place: 3, name: 'Оля' },
    ],
  });
});

test('the next round begins with its own board, and the lowest score chooses', () => {
  const { game, olia, taras } = startGame();
  game.openQuestion(1);
  olia.press(1);
  game.markCorrect(1, attemptId(game));
  game.showBoard(1);
  makeMistake(game, taras, 2);
  playRound(game, [3]);

  expect(game.startRound(2)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({
    phase: 'board',
    roundName: 'Раунд 2',
    categories: [{ name: 'Космос', questions: [{ price: 500, played: false }] }],
    players: [
      { name: 'Оля', score: 100 },
      { name: 'Тарас', score: -200 },
    ],
    chooser: 'Тарас',
  });
  expect(game.hostView()).toMatchObject({ phase: 'board', roundNumber: 2 });
  expect(olia.view()).toMatchObject({ status: { kind: 'board', chooser: 'Тарас' } });
  expect(game.openQuestion(4)).toEqual({ ok: true });
});

test.each([
  [0, 'Оля'],
  [0.49, 'Оля'],
  [0.5, 'Ніна'],
  [0.99, 'Ніна'],
])('chance %d gives the choice to %s of the two with the lowest score', (random, chooser) => {
  const { game, taras } = startGame({ random });
  game.joinPlayer('Ніна');
  game.openQuestion(1);
  taras.press(1);
  game.markCorrect(1, attemptId(game));
  game.showBoard(1);
  playRound(game, [2, 3]);

  game.startRound(2);

  expect(game.tvView()).toMatchObject({ chooser });
});

test('after the last round the scores wait for the final', () => {
  const { game } = startGame();
  playRound(game);
  game.startRound(2);
  playRound(game, [4]);

  expect(game.tvView()).toMatchObject({
    phase: 'scores',
    roundName: 'Раунд 2',
    nextRoundName: null,
  });
  expect(game.hostView()).toMatchObject({ phase: 'scores', nextRound: null });
  expect(game.startRound(3)).toEqual({ ok: false, reason: 'Такого раунду немає' });
});

test('starting the next round twice does not choose the player again', () => {
  let chance = 0;
  const { game } = startGame({ random: () => chance });
  playRound(game);
  game.startRound(2);
  chance = 0.9;

  expect(game.startRound(2)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({ phase: 'board', chooser: 'Оля' });
});

test('the next round cannot start before this one is over', () => {
  const { game } = startGame();

  expect(game.startRound(2)).toEqual({ ok: false, reason: 'Спершу завершіть цей раунд' });
  expect(game.tvView()).toMatchObject({ phase: 'board', roundName: 'Раунд 1' });
});

test('a round ended early shows the scores, and its other questions are gone', () => {
  const { game, olia } = startGame();
  makeMistake(game, olia, 1);

  expect(game.endRound(1)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({
    phase: 'scores',
    roundName: 'Раунд 1',
    players: [
      { name: 'Тарас', score: 0 },
      { name: 'Оля', score: -100 },
    ],
  });
  expect(game.hostView()).toMatchObject({ phase: 'scores', nextRound: { number: 2 } });
  expect(game.openQuestion(2)).toEqual({ ok: false, reason: 'Цей раунд уже завершено' });
  expect(game.tvView()).toMatchObject({ phase: 'scores' });
  expect(game.startRound(2)).toEqual({ ok: true });
});

test('a late or repeated request to end a round does not end the next one', () => {
  const { game } = startGame();
  game.endRound(1);
  expect(game.endRound(1)).toEqual({ ok: true });
  game.startRound(2);

  expect(game.endRound(1)).toEqual({ ok: false, reason: 'Цей раунд уже завершено' });

  expect(game.tvView()).toMatchObject({ phase: 'board', roundName: 'Раунд 2' });
});

test('a round cannot end while a question or its answer is on the screens', () => {
  const { game } = startQuestion();
  const refused = { ok: false, reason: 'Спершу поверніться до дошки' };

  expect(game.endRound(1)).toEqual(refused);
  expect(game.tvView()).toMatchObject({ phase: 'question' });
  game.closeQuestion(2);
  expect(game.endRound(1)).toEqual(refused);
  expect(game.tvView()).toMatchObject({ phase: 'answer' });
});

test('before the start no round can begin or end', () => {
  const game = openLobby();

  expect(game.startRound(1)).toEqual({ ok: false, reason: 'Гра ще не почалася' });
  expect(game.endRound(1)).toEqual({ ok: false, reason: 'Гра ще не почалася' });
  expect(game.tvView()).toMatchObject({ phase: 'lobby' });
});

/** Lets time pass, in seconds. */
const wait = (seconds: number) => vi.advanceTimersByTime(seconds * 1000);

test('a question nobody answers in 30 seconds closes and shows its answer', () => {
  const { game, olia } = startQuestion();
  expect(game.tvView()).toMatchObject({ phase: 'question', answering: null, timeLeft: 30_000 });

  wait(29.9);
  expect(game.tvView()).toMatchObject({ phase: 'question', timeLeft: 100 });
  wait(0.1);

  expect(game.tvView()).toMatchObject({ phase: 'answer', answer: 'Кіану Рівз' });
  expect(game.hostView()).toMatchObject({ phase: 'answer' });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'answer' } });
  game.showBoard(2);
  expect(game.tvView()).toMatchObject({ phase: 'board', chooser: 'Оля' });
});

test('the time of the question stands still during an attempt and goes on after a mistake', () => {
  const { game, taras } = startQuestion();
  wait(13);
  taras.press(2);
  expect(game.tvView()).toMatchObject({ answering: 'Тарас', timeLeft: 10_000 });
  wait(4);
  expect(game.tvView()).toMatchObject({ timeLeft: 6_000, timeLimit: 10_000 });

  game.markWrong(2, attemptId(game));

  expect(game.tvView()).toMatchObject({ answering: null, timeLeft: 17_000, timeLimit: 30_000 });
  wait(16.9);
  expect(game.tvView()).toMatchObject({ phase: 'question' });
  wait(0.1);
  expect(game.tvView()).toMatchObject({ phase: 'answer' });
  expect(taras.view()).toMatchObject({ score: -200 });
});

test('an attempt that is not judged in 10 seconds is a mistake', () => {
  const { game, olia, taras } = startQuestion();
  wait(13);
  taras.press(2);
  const id = attemptId(game);

  wait(9.9);
  expect(taras.view()).toMatchObject({ score: 0, status: { kind: 'attempt' } });
  wait(0.1);

  expect(taras.view()).toMatchObject({ score: -200, status: { kind: 'out' } });
  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'open' } });
  expect(game.hostView()).toMatchObject({ attempt: null, canReturn: false });
  expect(game.tvView()).toMatchObject({ answering: null, timeLeft: 17_000 });

  // The host was about to judge it: the points do not change again.
  expect(game.markWrong(2, id)).toEqual({ ok: true });
  expect(game.markCorrect(2, id)).toEqual({ ok: false, reason: 'Цю спробу вже оцінено' });
  expect(taras.view()).toMatchObject({ score: -200 });
});

test('a question returned to the board has all its time when it is opened again', () => {
  const { game, taras } = startQuestion();
  wait(13);
  taras.press(2);
  wait(4);
  game.returnQuestion(2);

  // Long enough for both the attempt and the question to run out, if their time still went on.
  wait(20);
  expect(taras.view()).toMatchObject({ score: 0, status: { kind: 'board' } });
  game.openQuestion(2);
  expect(game.tvView()).toMatchObject({ phase: 'question', answering: null, timeLeft: 30_000 });

  wait(29.9);
  expect(game.tvView()).toMatchObject({ phase: 'question', timeLeft: 100 });
  expect(taras.view()).toMatchObject({ score: 0 });
});

test('opening an open question again does not give it more time', () => {
  const { game } = startQuestion();
  wait(13);

  expect(game.openQuestion(2)).toEqual({ ok: true });

  expect(game.tvView()).toMatchObject({ timeLeft: 17_000 });
});

test('closing an earlier question again does not stop the time of the next one', () => {
  const { game } = startQuestion();
  game.closeQuestion(2);
  game.showBoard(2);
  game.openQuestion(1);
  wait(13);

  expect(game.closeQuestion(2)).toEqual({ ok: true });

  wait(17);
  expect(game.tvView()).toMatchObject({ phase: 'answer', answer: 'Титанік' });
});

test('the screens are told only about the changes that time has made', () => {
  const onTimeUp = vi.fn();
  const { game, olia, taras } = startGame({ onTimeUp });
  game.openQuestion(1);
  wait(20);
  game.closeQuestion(1);
  game.showBoard(1);
  game.openQuestion(2);
  taras.press(2);
  game.markCorrect(2, attemptId(game));
  game.showBoard(2);
  game.openQuestion(3);
  game.returnQuestion(3);
  wait(60);
  expect(onTimeUp).not.toHaveBeenCalled();

  game.openQuestion(3);
  olia.press(3);
  wait(10);
  expect(onTimeUp).toHaveBeenCalledTimes(1);
  wait(30);
  expect(onTimeUp).toHaveBeenCalledTimes(2);
  expect(game.tvView()).toMatchObject({ phase: 'answer' });
});

const final = `# Фінал
Натяк: Космос
Питання: Яка планета найменша?
= Меркурій`;

/** A correct set; each case below breaks it in one place. Line 5 is the first answer. */
const lines = [
  '# Раунд 1',
  '',
  '## Кіно',
  '100: Перше питання?',
  '= Перша відповідь',
  '200: Друге питання?',
  '= Друга відповідь',
  ...final.split('\n'),
];

/** Replaces `count` lines, starting at the 1-based line number, with the given ones. */
const broken = (line: number, count: number, ...replacement: string[]) =>
  lines.toSpliced(line - 1, count, ...replacement).join('\n');

test.each([
  ['no answer', broken(5, 1), 4, 'Питання без відповіді'],
  ['an empty answer', broken(5, 1, '='), 5, 'Порожня відповідь'],
  ['only a note as the answer', broken(5, 1, '= (нотатка)'), 5, 'Порожня відповідь'],
  ['no answer to the last question of a round', broken(7, 1), 6, 'Питання без відповіді'],
  ['a second answer', broken(5, 1, '= Одна', '= Друга'), 6, 'Відповідь без питання'],
  ['no question text', broken(4, 1, '100:'), 4, 'Порожнє питання'],
  ['a price in words', broken(4, 1, 'сто: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a zero price', broken(4, 1, '0: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a negative price', broken(4, 1, '-100: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a fractional price', broken(4, 1, '1.5: Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['no price', broken(4, 1, ': Питання?'), 4, 'Неправильна ціна: потрібне ціле число, більше за 0'],
  ['a question outside a category', broken(3, 1), 3, 'Питання поза категорією'],
  ['a category outside a round', broken(1, 1), 2, 'Категорія поза раундом'],
  ['a round with no categories', broken(1, 0, '# Порожній'), 1, 'Порожній раунд'],
  ['a category with no questions', broken(3, 0, '## Порожня'), 3, 'Порожня категорія'],
  ['a round with no name', broken(1, 1, '#'), 1, 'Раунд без назви'],
  ['a category with no name', broken(3, 1, '##'), 3, 'Категорія без назви'],
  ['a line of an unknown kind', broken(2, 1, 'просто текст'), 2, 'Незрозумілий рядок'],
  ['no rounds', final, 1, 'Немає жодного раунду'],
  ['no final', lines.slice(0, 7).join('\n'), 7, 'Немає фіналу'],
  ['a round after the final', `${lines.join('\n')}\n# Раунд 2\n## Музика\n100: Питання?\n= Так`, 8, 'Фінал має бути останнім'],
  ['two finals', `${lines.join('\n')}\n${final}`, 12, 'Фінал може бути лише один'],
  ['a category in the final', broken(9, 0, '## Космос'), 9, 'У фіналі немає категорій'],
  ['no hint in the final', broken(9, 1), 8, 'У фіналі немає натяку'],
  ['an empty hint', broken(9, 1, 'Натяк:'), 9, 'Порожній натяк'],
  ['no question in the final', broken(10, 2), 8, 'У фіналі немає питання'],
  ['no answer in the final', broken(11, 1), 10, 'Питання без відповіді'],
  ['two hints', broken(9, 0, 'Натяк: Музика'), 10, 'Натяк може бути лише один'],
  ['two final questions', broken(12, 0, 'Питання: Друге?', '= Так'), 12, 'Питання у фіналі може бути лише одне'],
  ['no colon after the price', broken(4, 1, '100 Питання?'), 4, 'Після ціни немає двокрапки'],
  ['a stray line with its own answer', broken(6, 0, 'Питання?', '= Так'), 6, 'Незрозумілий рядок'],
  ['only a stray line in a category', broken(3, 0, '## Музика', 'Питання?', '= Так'), 4, 'Незрозумілий рядок'],
  ['a question on two lines', broken(5, 0, 'продовження'), 5, 'Незрозумілий рядок'],
  ['a category with questions in the final', broken(12, 0, '## Космос', '100: Питання?', '= Так'), 12, 'У фіналі немає категорій'],
  ['the final written as a category', broken(8, 1, '## Фінал'), 8, 'Фінал починається з одного #'],
  ['brackets left open in an answer', broken(5, 1, '= Так (нотатка'), 5, 'Дужку не закрито'],
  ['a file in another encoding', broken(2, 2, '\uFFFD\uFFFD', '\uFFFD'), 2, 'Файл збережено не в UTF-8'],
])('a question set with %s opens no lobby and names the line', (_, source, line, reason) => {
  expect(createGame(source, access)).toEqual({ ok: false, errors: [{ line, reason }] });
});

test('reports every mistake in the file at once, in the order of lines', () => {
  const source = broken(4, 2, 'сто: Перше питання?').replace('Натяк: Космос\n', '');

  const result = createGame(source, access);

  if (result.ok) throw new Error('The question set was accepted');
  expect(result.errors.map(({ line }) => line)).toEqual([4, 4, 7]);
});

test('a mistake never quotes the file, because the TV shows it to everyone', () => {
  const result = createGame(broken(4, 1, 'Хто зіграв Нео: актор?'), access);

  expect(JSON.stringify(result)).not.toContain('Нео');
});

test('accepts a colon after the heading of the final', () => {
  expect(createGame(broken(8, 1, '# Фінал:'), access).ok).toBe(true);
});
