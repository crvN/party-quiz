import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, onTestFinished, test, vi } from 'vitest';
import type { Connection } from '@/connection/connection';
import { ConnectionProvider } from '@/connection/ConnectionProvider';
import { createFakeConnection } from '@/connection/fakeConnection';
import { openLobby, startGame, twoRounds } from '@/dev/sampleGame';
import { HostScreen } from './HostScreen';

function openHost(path: string, actions: Partial<Connection> = {}) {
  const connection = createFakeConnection(true, actions);
  render(
    <ConnectionProvider connection={connection}>
      <MemoryRouter initialEntries={[path]}>
        <HostScreen />
      </MemoryRouter>
    </ConnectionProvider>,
  );
  return connection;
}

test('the host joins with the key from the link and then sees the players', async () => {
  const game = openLobby();
  const joinHost = vi.fn<Connection['joinHost']>(async () => {
    game.joinHost();
    connection.setView(game.hostView());
    return { ok: true };
  });
  const connection = openHost('/host#host-key', { joinHost });

  fireEvent.click(screen.getByRole('button', { name: 'Вести гру' }));

  expect(await screen.findByText('Поки нікого')).toBeTruthy();
  expect(joinHost.mock.calls).toEqual([['host-key']]);

  game.joinPlayer('Оля');
  act(() => connection.setView(game.hostView()));

  expect(within(screen.getByRole('list', { name: 'Гравці' })).getByText('Оля')).toBeTruthy();
  expect(screen.queryByText('Поки нікого')).toBe(null);
});

test('without a key in the address there is no way to join as the host', () => {
  openHost('/host');

  expect(screen.queryByRole('button')).toBe(null);
  expect(screen.getByText('Відскануйте QR-код хоста на телевізорі.')).toBeTruthy();
});

test('a refused host sees the reason', async () => {
  openHost('/host#old', { joinHost: async () => ({ ok: false, reason: 'Посилання не діє' }) });

  fireEvent.click(screen.getByRole('button', { name: 'Вести гру' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Посилання не діє');
});

test('the page asks to return to the game of its link', () => {
  const resume = vi.fn<Connection['resume']>();

  openHost('/host#host-key', { resume });

  expect(resume).toHaveBeenCalledWith('host', 'host-key');
});

const startButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Почати гру' });

test('the host starts the game once there are enough players', async () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  const connection = openHost('/host#host-key', {
    startGame: async () => {
      const reply = game.start();
      connection.setView(game.hostView());
      return reply;
    },
  });
  act(() => connection.setView(game.hostView()));

  expect(startButton().disabled).toBe(true);
  expect(screen.getByText('Щоб почати, потрібно щонайменше 2 гравці')).toBeTruthy();

  game.joinPlayer('Тарас');
  act(() => connection.setView(game.hostView()));
  expect(screen.queryByText('Щоб почати, потрібно щонайменше 2 гравці')).toBe(null);
  fireEvent.click(startButton());

  expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
});

test('the host cannot start without a connection, and may try again after a lost answer', async () => {
  const game = openLobby();
  game.joinPlayer('Оля');
  game.joinPlayer('Тарас');
  const connection = openHost('/host#host-key', {
    startGame: () => Promise.reject(new Error('timeout')),
  });
  act(() => connection.setView(game.hostView()));

  act(() => connection.setOnline(false));
  expect(startButton().disabled).toBe(true);
  act(() => connection.setOnline(true));
  fireEvent.click(startButton());
  expect(startButton().disabled).toBe(true);

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(startButton().disabled).toBe(false);
});

type Actions = Pick<
  Connection,
  | 'openQuestion'
  | 'returnQuestion'
  | 'closeQuestion'
  | 'showBoard'
  | 'markCorrect'
  | 'markWrong'
  | 'endRound'
  | 'startRound'
>;

/** The phone of a host who has started a game, with a connection that runs the real rules. */
function openBoard(replaced: Partial<Actions> = {}, source?: string) {
  const { game, olia, taras } = startGame(source);
  /** Sends the phone its view after something has happened in the game. */
  const update = () => act(() => connection.setView(game.hostView()));
  const run = (action: keyof Actions) => async (id: number, attemptId = NaN) => {
    const reply = game[action](id, attemptId);
    connection.setView(game.hostView());
    return reply;
  };
  const openQuestion = vi.fn(run('openQuestion'));
  const connection = openHost('/host#host-key', {
    openQuestion,
    returnQuestion: run('returnQuestion'),
    closeQuestion: run('closeQuestion'),
    showBoard: run('showBoard'),
    markCorrect: run('markCorrect'),
    markWrong: run('markWrong'),
    endRound: run('endRound'),
    startRound: run('startRound'),
    ...replaced,
  });
  update();
  return { connection, openQuestion, game, olia, taras, update };
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const click = (name: string) => fireEvent.click(button(name));

test('the host looks at a question alone, and may go back without opening it', () => {
  const { openQuestion } = openBoard();

  click('Кіно, 200');

  expect(screen.getByRole('heading', { name: 'Хто зіграв Нео?' })).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(screen.getByText('досить прізвища')).toBeTruthy();

  click('Назад');

  expect(button('Кіно, 200').disabled).toBe(false);
  expect(openQuestion).not.toHaveBeenCalled();
});

test('the host opens a question, closes it and returns to a board where it is played', async () => {
  stopTime();
  openBoard();

  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  expect(screen.getByText('Питання на телевізорі')).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(screen.getByText('досить прізвища')).toBeTruthy();

  click('Закрити питання');
  await serverAnswers();
  expect(screen.getByText('Відповідь на телевізорі')).toBeTruthy();

  settle();
  click('До дошки');
  await serverAnswers();
  expect(screen.getByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
  expect(button('Кіно, 200').disabled).toBe(true);
  expect(button('Кіно, 100').disabled).toBe(false);
});

test('the host returns a question opened by mistake', async () => {
  openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  click('Повернути на дошку');

  expect(await screen.findByRole('heading', { name: 'Раунд 1' })).toBeTruthy();
  expect(button('Кіно, 200').disabled).toBe(false);
});

test('without a connection the host cannot open a question, but can go back', () => {
  const { connection } = openBoard();
  click('Кіно, 200');

  act(() => connection.setOnline(false));

  expect(button('Відкрити').disabled).toBe(true);
  expect(button('Назад').disabled).toBe(false);
});

test('while an action is on its way no other can be sent, and a lost answer allows another try', async () => {
  let fail = () => {};
  openBoard({
    closeQuestion: () =>
      new Promise((_, reject) => {
        fail = () => reject(new Error('timeout'));
      }),
  });
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  click('Закрити питання');
  expect(button('Закрити питання').disabled).toBe(true);
  expect(button('Повернути на дошку').disabled).toBe(true);

  fail();
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Сервер не відповідає. Спробуйте ще раз.',
  );
  expect(button('Закрити питання').disabled).toBe(false);
});

/** Lets half a second pass, after which a new attempt can be judged. */
const settle = () => act(() => vi.advanceTimersByTime(500));

/** `findBy` waits for the clock, so with a stopped one a test waits for the answer like this. */
const serverAnswers = () => act(async () => {});

/** Stops the clock of the page, so that only `settle` moves it. */
function stopTime() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
}

test('the host judges attempts one by one until the question is closed', async () => {
  stopTime();
  const { olia, taras, update } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  expect(screen.queryByRole('button', { name: 'Правильно' })).toBe(null);

  taras.press(2);
  update();
  expect(screen.getByText('Відповідає Тарас')).toBeTruthy();
  expect(screen.getByText('Кіану Рівз')).toBeTruthy();
  expect(button('Повернути на дошку').disabled).toBe(false);
  expect(screen.queryByRole('button', { name: 'Закрити питання' })).toBe(null);

  settle();
  click('Невірно');
  await serverAnswers();
  expect(screen.getByText('Питання на телевізорі')).toBeTruthy();
  expect(taras.view()).toMatchObject({ score: -200 });
  expect(screen.queryByRole('button', { name: 'Повернути на дошку' })).toBe(null);

  olia.press(2);
  update();
  expect(screen.queryByRole('button', { name: 'Повернути на дошку' })).toBe(null);
  settle();
  click('Правильно');

  await serverAnswers();
  expect(screen.getByText('Відповідь на телевізорі')).toBeTruthy();
  expect(olia.view()).toMatchObject({ score: 200 });
});

test('a host who closes the question just after a press is asked to judge it first', async () => {
  const { taras } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await screen.findByText('Питання на телевізорі');

  // The phone of the host does not know about the press yet.
  taras.press(2);
  click('Закрити питання');

  expect((await screen.findByRole('alert')).textContent).toBe('Спершу оцініть спробу');
  expect(screen.getByText('Відповідає Тарас')).toBeTruthy();
});

test('a verdict cannot be sent without a connection or while another is on its way', async () => {
  stopTime();
  const { taras, connection, update } = openBoard({ markWrong: () => new Promise(() => {}) });
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  taras.press(2);
  update();

  act(() => connection.setOnline(false));
  expect(button('Правильно').disabled).toBe(true);
  expect(button('Невірно').disabled).toBe(true);

  act(() => connection.setOnline(true));
  settle();
  click('Невірно');
  expect(button('Правильно').disabled).toBe(true);
  expect(button('Невірно').disabled).toBe(true);
  expect(button('Повернути на дошку').disabled).toBe(true);
});

test('a double tap on a verdict does not judge the next player, who has just pressed', async () => {
  stopTime();
  const { olia, taras, update } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  taras.press(2);
  update();
  settle();

  click('Невірно');
  await serverAnswers();
  olia.press(2);
  update();
  click('Невірно');
  click('Правильно');

  expect(olia.view()).toMatchObject({ score: 0, status: { kind: 'attempt' } });
  settle();
  expect(button('Невірно').disabled).toBe(false);
});

test('an error about one verdict is gone together with its attempt', async () => {
  stopTime();
  const { game, olia, taras, update } = openBoard({
    // The server has judged the attempt, but its answer got lost.
    markWrong: async (questionId, attemptId) => {
      game.markWrong(questionId, attemptId);
      throw new Error('disconnected');
    },
  });
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  taras.press(2);
  update();
  settle();

  click('Невірно');
  await serverAnswers();
  expect(screen.getByRole('alert')).toBeTruthy();
  update();
  olia.press(2);
  update();

  expect(screen.getByText('Відповідає Оля')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBe(null);
});

test('a tap meant for the question does not skip the answer when the time has just run out', async () => {
  stopTime();
  const { game, update } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  expect(button('Повернути на дошку').disabled).toBe(false);

  // «До дошки» appears in the place of «Повернути на дошку».
  game.closeQuestion(2);
  update();

  expect(button('До дошки').disabled).toBe(true);
  settle();
  expect(button('До дошки').disabled).toBe(false);
});

test('the request to judge an attempt is gone once its time has run out', async () => {
  stopTime();
  const { game, olia, taras, update } = openBoard();
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  taras.press(2);
  click('Закрити питання');
  await serverAnswers();
  expect(screen.getByRole('alert').textContent).toBe('Спершу оцініть спробу');

  // What the server does when the time for the answer is up.
  game.markWrong(2, 1);
  update();
  expect(screen.getByText('Питання на телевізорі')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBe(null);

  olia.press(2);
  update();
  expect(screen.queryByRole('alert')).toBe(null);
});

test('after the last question the host goes to the scores and opens the next round', async () => {
  stopTime();
  const { game } = openBoard({}, twoRounds);
  game.openQuestion(1);
  game.closeQuestion(1);
  game.showBoard(1);
  click('Кіно, 200');
  click('Відкрити');
  await serverAnswers();
  click('Закрити питання');
  await serverAnswers();
  settle();

  click('До рахунку');
  await serverAnswers();
  expect(screen.getByRole('heading', { name: 'Раунд 1 завершено' })).toBeTruthy();
  // The second tap of a double one must not open the round.
  expect(button('Далі: Раунд 2').disabled).toBe(true);

  settle();
  click('Далі: Раунд 2');
  await serverAnswers();
  expect(screen.getByRole('heading', { name: 'Раунд 2' })).toBeTruthy();
  expect(button('Космос, 500').disabled).toBe(false);
});

test('the host ends a round early only after confirming it', async () => {
  stopTime();
  const { game } = openBoard({}, twoRounds);

  click('Завершити раунд');
  expect(screen.getByText('Незіграних питань: 2')).toBeTruthy();
  // The second tap of a double one must not confirm.
  expect(button('Завершити').disabled).toBe(true);
  click('Назад');
  expect(button('Кіно, 200').disabled).toBe(false);
  expect(game.tvView()).toMatchObject({ phase: 'board' });

  click('Завершити раунд');
  settle();
  click('Завершити');
  await serverAnswers();
  expect(screen.getByRole('heading', { name: 'Раунд 1 завершено' })).toBeTruthy();
});

test('the host cannot go back while the round is already ending', () => {
  stopTime();
  openBoard({ endRound: () => new Promise(() => {}) }, twoRounds);
  click('Завершити раунд');
  settle();

  click('Завершити');

  expect(button('Завершити').disabled).toBe(true);
  expect(button('Назад').disabled).toBe(true);
});

test('a confirmation left open for one round does not turn into one for the next', () => {
  const { game, update } = openBoard({}, twoRounds);
  click('Завершити раунд');

  // Another tab of the host moves the game on while this one has no connection.
  game.endRound(1);
  game.startRound(2);
  update();

  expect(screen.queryByText('Завершити раунд?')).toBe(null);
  expect(button('Космос, 500').disabled).toBe(false);
});

test('a round can neither end nor begin without a connection', () => {
  stopTime();
  const { game, connection, update } = openBoard({}, twoRounds);
  act(() => connection.setOnline(false));
  click('Завершити раунд');
  settle();
  expect(button('Завершити').disabled).toBe(true);

  game.endRound(1);
  update();
  settle();
  expect(button('Далі: Раунд 2').disabled).toBe(true);
});

test('after the last round the host sees that the final is next', () => {
  const { game, update } = openBoard();

  game.endRound(1);
  update();

  expect(screen.getByText('Далі: фінал')).toBeTruthy();
  expect(screen.queryByRole('button')).toBe(null);
});
